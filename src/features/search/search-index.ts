import type { Row } from "../../graph/tree";
import type { Snapshot } from "../../index-model";

export type Target = { path: string; line: number; endLine: number };
export function searchIndex(rows: Row[], repo: Snapshot) {
	const entries = rows.flatMap(({ path, count }) => {
		const item = (name: string, kind: string, line: number, column = 0) => ({
			column,
			path,
			name,
			kind,
			line,
			label: name.toLowerCase(),
			key: `${name} ${path}`.toLowerCase(),
		});
		return [
			item(path.split("/").at(-1) ?? path, count ? "folder" : "file", 0),
			...(Object.hasOwn(repo.analysis, path)
				? repo.analysis[path].definitions.map((d) =>
						item(d.name, d.kind, d.line, d.column),
					)
				: []),
		];
	});
	return (query: string) => {
		const terms = query.trim().toLowerCase().replaceAll("\\", "/").split(/\s+/);
		const buckets = [[], [], [], []] as (typeof entries)[];
		for (const entry of entries) {
			if (!terms.every((t) => entry.key.includes(t))) continue;
			const score =
				entry.label === terms[0]
					? 0
					: entry.label.startsWith(terms[0])
						? 1
						: entry.label.includes(terms[0])
							? 2
							: 3;
			if (buckets[score].length < 80) buckets[score].push(entry);
		}
		return buckets.flat().slice(0, 80);
	};
}
