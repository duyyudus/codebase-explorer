import { FileCode2 } from "lucide-react";
import { useState } from "react";
import { within } from "../../graph/architecture";
import type { Site } from "../../graph/dependencies";
import { openSource } from "../../state/actions";
import { useRepository } from "../../state/repository";

function Resolution({
	local,
	notes,
}: {
	local: Site[];
	notes: import("../../index-model").Snapshot["issues"];
}) {
	const inferred = local.filter((s) => s.inferred).length;
	const ambiguous = notes.filter(
		(n) => n.ambiguous || n.message.startsWith("Ambiguous"),
	).length;
	const external = notes.filter((n) => n.external).length;
	const unresolved = notes.filter(
		(n) =>
			!n.external && !n.ambiguous && /^(Unresolved|Computed)/.test(n.message),
	).length;
	if (!local.length && !ambiguous && !external && !unresolved) return null;
	return (
		<details className="resolution">
			<summary>Dependency resolution</summary>
			<div>
				Explicit local links <span>{local.length - inferred}</span>
			</div>
			<div>
				Inferred links <span>{inferred}</span>
			</div>
			<div>
				Ambiguous <span>{ambiguous}</span>
			</div>
			<div>
				Unresolved <span>{unresolved}</span>
			</div>
			<div>
				External or unknown <span>{external}</span>
			</div>
		</details>
	);
}
export function AnalysisPanel({ path }: { path: string }) {
	const { repo, sites } = useRepository();
	const info = Object.hasOwn(repo.analysis, path)
		? repo.analysis[path]
		: undefined;
	const [shown, show] = useState(50);
	const local = path ? sites.filter((s) => within(s.from, path)) : sites;
	const notes = path
		? repo.issues.filter((i) => within(i.path, path))
		: repo.issues;
	return (
		<>
			{info && (
				<section className="sourceTools">
					<h3>Source code</h3>
					<button
						type="button"
						className="viewSource"
						onClick={() => openSource(path)}
					>
						<FileCode2 size={15} />
						View source
					</button>
					<details open={info.definitions.length <= 10}>
						<summary>Definitions ({info.definitions.length})</summary>
						{info.definitions.slice(0, shown).map((d) => (
							<button
								type="button"
								className="jump"
								onClick={() => openSource(path, d.line, d.column)}
								key={`${d.line}-${d.column}-${d.kind}-${d.name}-${d.endLine}`}
							>
								{d.kind} {d.name} · L{d.line}–{d.endLine}
								{d.signature && <span> · Clang {d.signature}</span>}
							</button>
						))}
						{info.definitions.length > shown && (
							<button type="button" onClick={() => show(shown + 50)}>
								Show more
							</button>
						)}
					</details>
					<details>
						<summary>Import statements ({info.imports.length})</summary>
						{info.imports.map((d) => (
							<button
								type="button"
								className="jump"
								onClick={() => openSource(path, d.line, d.column)}
								key={`${d.line}-${d.column}-${d.text}`}
							>
								L{d.line} {d.text}
							</button>
						))}
					</details>
				</section>
			)}
			{(notes.length > 0 || local.length > 0) && (
				<details className="diagnostics">
					<summary>Analysis details &amp; notes</summary>
					<Resolution local={local} notes={notes} />
					{[false, true].map((external) => {
						const issues = notes.filter(
							(i) => Boolean(i.external) === external,
						);
						return (
							issues.length > 0 && (
								<details key={String(external)}>
									<summary>
										{external ? "External references" : "Index notes"} (
										{issues.length})
									</summary>
									{issues.slice(0, shown).map((i, index) => (
										<code key={JSON.stringify([index, i])}>
											{i.path}
											{i.line ? ` · L${i.line}` : ""} — {i.message}
										</code>
									))}
									{issues.length > shown && (
										<button type="button" onClick={() => show(shown + 50)}>
											Show more
										</button>
									)}
								</details>
							)
						);
					})}
				</details>
			)}
		</>
	);
}
