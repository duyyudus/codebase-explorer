import type { Snapshot } from "../index-model";
import { codeOnly, family, identifier, type ReferenceResult } from "../symbols";
import { sourceAt } from "./indexing/source";
import type { Point } from "./navigation/facts";
import { link } from "./navigation/link";
import { query, type ReadFacts, reader } from "./navigation/query";

export async function references(
	root: string,
	repo: Snapshot,
	path: string,
	name: string,
	max: number | undefined,
	stop: () => boolean,
	point?: Point,
	read: ReadFacts = reader(root, repo, max),
) {
	const result: ReferenceResult = { hits: [], skipped: 0, truncated: false };
	const lookup: ReadFacts =
		family(path) === "native" ? (file, text) => read(file, text, name) : read;
	const { pool, resolution, canonical, scoped, origin } = await query(
		repo,
		path,
		name,
		point,
		lookup,
		stop,
	);
	const targets = new Set(resolution.matches.map((m) => m.id));
	const files = scoped
		? [path]
		: Object.keys(repo.analysis).filter(
				(p) => family(p) === family(path) && repo.analysis[p].sourceHash,
			);
	const limit = 500;
	let remaining = 48;
	// Keep eight reads in flight, consuming files in index order so the
	// structural budget and truncation point stay deterministic.
	const fetchFile = async (file: string) => {
		const analysis = repo.analysis[file];
		const { source } = await sourceAt(
			root,
			repo,
			file,
			analysis.sourceHash,
			max,
		);
		return { file, analysis, source };
	};
	if (stop()) return result;
	const queue = files.slice(0, 8).map(fetchFile);
	for (let i = 0; i < files.length; i++) {
		if (stop()) break;
		const slot = i % queue.length;
		const { file, analysis, source } = await queue[slot];
		if (stop()) break;
		if (i + queue.length < files.length)
			queue[slot] = fetchFile(files[i + queue.length]);
		if (source === undefined) {
			result.skipped++;
			continue;
		}
		if (!source.includes(canonical)) continue;
		const f =
			file === path
				? origin
				: targets.size && remaining-- > 0
					? await lookup(file, source)
					: undefined;
		if (f && targets.size) {
			const aliases = new Set(
				f.aliases.filter((a) => a.original === canonical).map((a) => a.name),
			);
			let last = 0;
			for (const use of f.items) {
				if (
					use.line === last ||
					(use.role !== "use" && use.role !== "call") ||
					(use.name !== canonical && !aliases.has(use.name))
				)
					continue;
				const match = link(f, use, pool, repo.sites);
				if (!match.matches.some((d) => targets.has(d.id))) continue;
				last = use.line;
				if (result.hits.length === limit) {
					result.truncated = true;
					return result;
				}
				result.hits.push({
					path: file,
					line: use.line,
					confidence: match.confidence,
				});
			}
			continue;
		}
		const declarations = new Set(
			analysis.definitions
				.filter((d) => d.name.split(/::|\./).at(-1) === canonical)
				.map((d) => d.line),
		);
		const lines = codeOnly(source, file).split("\n");
		for (const [index, line] of lines.entries()) {
			if (!line.includes(canonical)) continue;
			let skip = declarations.has(index + 1);
			for (const token of line.matchAll(identifier)) {
				if (token[0] !== canonical) continue;
				if (skip) {
					skip = false;
					continue;
				}
				if (result.hits.length === limit) {
					result.truncated = true;
					return result;
				}
				result.hits.push({
					path: file,
					line: index + 1,
					confidence: "Textual",
				});
				break;
			}
		}
	}
	return result;
}
