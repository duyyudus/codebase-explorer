import { useCallback, useEffect, useRef, useState } from "react";
import { checkChanges, watchAvailable } from "../api/repository";
import { scan } from "../state/scan";

export function RefreshIndex() {
	const [progress, update] = useState("");
	const [failed, fail] = useState(false);
	const running = useRef(false);
	const [automatic, enable] = useState(true);
	const [offline, disconnect] = useState(false);
	const refresh = useCallback(async (manual = true) => {
		if (running.current) return;
		running.current = true;
		fail(false);
		update("Refreshing…");
		try {
			await scan(manual, (p) =>
				update(
					p.phase === "analyze"
						? `Analyzing ${p.processed}/${p.total}`
						: p.phase === "discover"
							? `Found ${p.found} files`
							: p.phase === "resolve"
								? "Resolving dependencies…"
								: "Preparing map…",
				),
			);
		} catch {
			fail(true);
		} finally {
			running.current = false;
			update("");
		}
	}, []);
	useEffect(() => {
		if (!automatic || !watchAvailable() || failed) return;
		const ctrl = new AbortController();
		let timer: number;
		async function poll() {
			try {
				if (!running.current) {
					const changed = await checkChanges(ctrl.signal);
					if (ctrl.signal.aborted) return;
					disconnect(false);
					if (changed) await refresh(false);
				}
			} catch {
				if (!ctrl.signal.aborted) disconnect(true);
			}
			if (!ctrl.signal.aborted) timer = window.setTimeout(poll, 1000);
		}
		void poll();
		return () => {
			ctrl.abort();
			clearTimeout(timer);
		};
	}, [automatic, refresh, failed]);
	return (
		<>
			{failed && (
				<small role="alert">Refresh failed. Showing previous index.</small>
			)}
			<button
				disabled={!!progress}
				type="button"
				onClick={() => void refresh()}
			>
				{progress || "Refresh index"}
			</button>
			{watchAvailable() && (
				<button
					type="button"
					aria-pressed={automatic}
					className="watchStatus"
					data-live={automatic && !failed && !offline}
					title={
						!automatic
							? "Resume automatic updates"
							: failed || offline
								? "Automatic updates unavailable. Try Refresh index."
								: "Pause automatic updates"
					}
					onClick={() => enable(!automatic)}
				>
					{!automatic ? "Paused" : failed || offline ? "Offline" : "Live"}
				</button>
			)}
		</>
	);
}
