import { useCallback, useEffect, useRef, useState } from "react";
import { needsRefresh, watchAvailable, watchChanges } from "../api/repository";
import { scan } from "../state/scan";

export function RefreshIndex() {
	const [progress, update] = useState("");
	const [failed, fail] = useState(false);
	const running = useRef(false);
	const [latest, notify] = useState<number>();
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
		if (!automatic || !watchAvailable() || failed) {
			notify(undefined);
			return;
		}
		const ctrl = new AbortController();
		let timer: number;
		async function connect() {
			try {
				for await (const revision of watchChanges(ctrl.signal)) {
					if (ctrl.signal.aborted) return;
					disconnect(false);
					notify(revision);
				}
				if (!ctrl.signal.aborted) {
					notify(undefined);
					disconnect(true);
				}
			} catch {
				if (ctrl.signal.aborted) return;
				notify(undefined);
				disconnect(true);
				timer = window.setTimeout(connect, 1000);
			}
		}
		void connect();
		return () => {
			ctrl.abort();
			clearTimeout(timer);
		};
	}, [automatic, failed]);
	// Coalesce notifications received during a scan, then check its published revision.
	useEffect(() => {
		if (
			automatic &&
			!failed &&
			!progress &&
			latest !== undefined &&
			needsRefresh(latest)
		)
			void refresh(false);
	}, [automatic, failed, progress, latest, refresh]);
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
