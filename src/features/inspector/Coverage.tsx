import { useState } from "react";
import { coverage, language, status } from "../../coverage";
import { reveal } from "../../state/actions";
import { set } from "../../state/history";
import { useRepository } from "../../state/repository";
import { useView } from "../../state/view";

const meanings: Record<string, string> = {
	Analyzed: "No syntax errors",
	Partial: "Parser reported errors",
	Skipped: "Analysis unavailable",
	"Tree only": "Unsupported type",
};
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
				{!!analysis?.recovery?.length && (
					<details>
						<summary>Parser recovery</summary>
						{analysis.recovery.join(", ")} · {analysis.rawErrors} initial
						diagnostics
					</details>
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
				{counts.Analyzed} / {total} clean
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
							<span className="statusName">{label}</span>
							<span className="meaning">{meanings[label]}</span>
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
			<details>
				<summary>File types and parser details</summary>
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

				{Array.from(languages, ([name, n]) => (
					<div key={name}>
						{name}
						<span>{n}</span>
					</div>
				))}
				<p>Select a status above to highlight matching files on the map.</p>
			</details>
		</div>
	);
}
