import { useState } from "react";
import { scan } from "../state/scan";

export function RefreshIndex() {
	const [progress, update] = useState("");
	const [failed, fail] = useState(false);
	async function refresh() {
		fail(false);
		update("Refreshing…");
		try {
			await scan(true, (p) =>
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
			update("");
		}
	}
	return (
		<>
			{failed && (
				<small role="alert">Refresh failed. Showing previous index.</small>
			)}
			<button disabled={!!progress} type="button" onClick={refresh}>
				{progress || "Refresh index"}
			</button>
		</>
	);
}
