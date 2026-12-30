import { useState } from "react";
import { coverage, language, status } from "../../coverage";
import { reveal } from "../../state/actions";
import { set } from "../../state/history";
import { useRepository } from "../../state/repository";
import { useView } from "../../state/view";
export function Coverage({ path }: { path: string }) {
	const { files, matches, repo } = useRepository();
	const highlight = useView((s) => s.highlight);
	const [limit, more] = useState(20);
	const matching = highlight
		? files.filter(
				(p) =>
					(!path || p.startsWith(`${path}/`)) && matches.get(highlight)?.has(p),
			)
		: [];

	if (files.includes(path)) {
		const state = status(repo, path);
		const analysis = repo.analysis[path];
		return (
			<div className="coverage" data-state={state}>
				<b>{language(path) ?? "Unsupported file"}</b> · {state}
				{state === "Analyzed" && repo.analysis[path].imports.length === 0 && (
					<p>No imports or includes found.</p>
				)}
				{analysis?.recovery?.length && (
					<p>
						{analysis.recovery.join(", ")} · {analysis.rawErrors} initial
						diagnostics
					</p>
				)}
				{state === "Partial" && (
					<p>
						{analysis.imports.length || analysis.definitions.length
							? "Partial results. Some symbols or dependencies may be missing."
							: "No symbols or imports recovered."}
					</p>
				)}
			</div>
		);
	}
	const { counts, total, languages, empty, recovered } = coverage(repo, path);
	const supported = total - counts["Tree only"];
	if (!total) return null;
	return (
		<div className="coverage">
			<b>Analysis coverage</b>
			<span>
				{counts.Analyzed} / {total}
			</span>
			{supported > 0 && (
				<p>
					{((100 * counts.Analyzed) / supported).toFixed(1)}% of {supported}{" "}
					supported files parsed cleanly
				</p>
			)}
			<div className="meter">
				{Object.entries(counts).map(([label, n]) => (
					<i
						key={label}
						data-state={label}
						style={{ width: `${(n / total) * 100}%` }}
					/>
				))}
			</div>
			{Object.entries(counts).map(
				([label, n]) =>
					n > 0 && (
						<button
							type="button"
							className="category"
							data-state={label}
							key={label}
							aria-pressed={highlight === label}
							onClick={() => {
								more(20);
								set({ highlight: highlight === label ? "" : label });
							}}
						>
							{label}
							<span>{n}</span>
						</button>
					),
			)}
			{highlight && (
				<div className="matchList">
					<button type="button" onClick={() => set({ highlight: "" })}>
						Clear highlight ×
					</button>
					{matching.slice(0, limit).map((file) => (
						<button type="button" key={file} onClick={() => reveal(file)}>
							{file}
						</button>
					))}
					{matching.length > limit && (
						<button type="button" onClick={() => more(limit + 20)}>
							Show more
						</button>
					)}
				</div>
			)}
			{recovered > 0 && <p>{recovered} clean after recovery</p>}
			{counts.Partial > 0 && (
				<p>
					{counts.Partial - empty} partial with results · {empty} without
					results
				</p>
			)}
			{!path && repo.buildEntries !== undefined && (
				<p>{repo.buildEntries} build configurations</p>
			)}
			<details>
				<summary>File types</summary>
				{Array.from(languages, ([name, n]) => (
					<div key={name}>
						{name}
						<span>{n}</span>
					</div>
				))}
				<p>
					Coverage counts files parsed without syntax errors. External and
					unresolved references are listed separately.
				</p>
			</details>
		</div>
	);
}
