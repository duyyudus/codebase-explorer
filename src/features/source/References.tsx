import { useEffect, useState } from "react";
import { workspaceHeaders } from "../../api/repository";
import { reveal } from "../../state/actions";
import { useRepository } from "../../state/repository";
import type { ReferenceResult } from "../../symbols";

export function References({
	path,
	name,
	close,
}: {
	path: string;
	name: string;
	close: () => void;
}) {
	const { repo } = useRepository();
	const [result, set] = useState<ReferenceResult | null>();
	useEffect(() => {
		set(undefined);
		const hash = repo.analysis[path].sourceHash ?? "";
		const ctrl = new AbortController();
		fetch(`/api/references?${new URLSearchParams({ path, name, hash })}`, {
			headers: { ...workspaceHeaders(), "x-explorer": "references" },
			signal: ctrl.signal,
		})
			.then(async (r) => {
				if (!r.ok) throw Error();
				const data = await r.json();
				if (!ctrl.signal.aborted) set(data);
			})
			.catch(() => {
				if (!ctrl.signal.aborted) set(null);
			});
		return () => ctrl.abort();
	}, [path, name, repo]);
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
				{result.hits.length} possible reference lines · exact name matches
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
					{hit.path}:{hit.line}
				</button>
			))}
		</>
	);
}
