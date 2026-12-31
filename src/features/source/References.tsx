import { useEffect, useState } from "react";
import { workspaceHeaders } from "../../api/repository";
import { reveal } from "../../state/actions";
import { useRepository } from "../../state/repository";
import type { ReferenceResult } from "../../symbols";

export function References({
	path,
	name,
	line,
	column,
	close,
}: {
	path: string;
	name: string;
	line: number;
	column: number;
	close: () => void;
}) {
	const { repo } = useRepository();
	const [result, set] = useState<ReferenceResult | null>();
	useEffect(() => {
		set(undefined);
		const hash = repo.analysis[path].sourceHash ?? "";
		const ctrl = new AbortController();
		fetch(
			`/api/references?${new URLSearchParams({ path, name, hash, line: String(line), column: String(column) })}`,
			{
				headers: { ...workspaceHeaders(), "x-explorer": "references" },
				signal: ctrl.signal,
			},
		)
			.then(async (r) => {
				if (!r.ok) throw Error();
				const data = await r.json();
				if (!ctrl.signal.aborted) {
					const order = [
						"Resolved",
						"Probable",
						"Ambiguous",
						"Textual",
						"Unresolved",
					];
					const result: ReferenceResult = data;
					result.hits.sort(
						(a, b) => order.indexOf(a.confidence) - order.indexOf(b.confidence),
					);
					set(result);
				}
			})
			.catch(() => {
				if (!ctrl.signal.aborted) set(null);
			});
		return () => ctrl.abort();
	}, [path, name, repo, line, column]);
	if (!result)
		return (
			<p role="status">
				{result === null
					? "References unavailable. Refresh the index and retry."
					: "Searching indexed files…"}
			</p>
		);
	return (
		<>
			<p role="status">
				{result.truncated ? "First " : ""}
				{result.hits.length} possible reference lines
				{result.skipped > 0 &&
					` · ${result.skipped} files changed or unavailable`}
			</p>
			{result.hits.map((hit) => (
				<button
					type="button"
					key={`${hit.path}:${hit.line}`}
					onClick={() => {
						close();
						reveal(hit.path, hit.line);
					}}
				>
					<small>{hit.confidence}</small>
					<span>
						{hit.path}:{hit.line}
					</span>
				</button>
			))}
		</>
	);
}
