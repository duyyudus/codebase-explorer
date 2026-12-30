import { FileCode2 } from "lucide-react";
import { useState } from "react";
import { openSource } from "../../state/actions";
import { useRepository } from "../../state/repository";

import { Coverage } from "./Coverage";

function Resolution({
	path,
	notes,
}: {
	path: string;
	notes: import("../../index-model").Snapshot["issues"];
}) {
	const { sites } = useRepository();
	const local = sites.filter(
		(s) => !path || s.from === path || s.from.startsWith(`${path}/`),
	);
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
				Local links <span>{local.length - inferred}</span>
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
	const { repo } = useRepository();
	const info = Object.hasOwn(repo.analysis, path)
		? repo.analysis[path]
		: undefined;
	const [shown, show] = useState(50);
	const notes = repo.issues.filter(
		(i) => !path || i.path === path || i.path.startsWith(`${path}/`),
	);
	return (
		<>
			<Coverage path={path} />
			<Resolution path={path} notes={notes} />

			{info && (
				<>
					<button
						type="button"
						className="clear"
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
								key={`${d.line}-${d.column}`}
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
						<summary>Imports and includes ({info.imports.length})</summary>
						{info.imports.map((d) => (
							<button
								type="button"
								className="jump"
								onClick={() => openSource(path, d.line, d.column)}
								key={`${d.line}-${d.column}`}
							>
								L{d.line} {d.text}
							</button>
						))}
					</details>
				</>
			)}
			{[false, true].map((external) => {
				const issues = notes.filter((i) => Boolean(i.external) === external);
				return (
					issues.length > 0 && (
						<details key={String(external)}>
							<summary>
								{external ? "External or unresolved" : "Index notes"} (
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
		</>
	);
}
