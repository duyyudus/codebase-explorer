import type { Snapshot } from "../../index-model";
import type { Candidate, Resolution } from "../../navigation";
import { family } from "../../symbols";
import { sourceAt } from "../indexing/source";
import { extractFacts, type Facts, type Point } from "./facts";
import { imported, link } from "./link";
import { candidate, local } from "./resolve";

export type ReadFacts = (
	path: string,
	text?: string,
	focus?: string,
) => Promise<Facts | undefined>;
export function reader(root: string, repo: Snapshot, max?: number): ReadFacts {
	return async (path, text, focus) => {
		const source =
			text ??
			(await sourceAt(root, repo, path, repo.analysis[path]?.sourceHash, max))
				.source;
		if (source === undefined) return;
		try {
			return await extractFacts(
				path,
				source,
				repo.analysis[path]?.recovery,
				focus,
			);
		} catch {
			return;
		}
	};
}
export function at(f: Facts | undefined, name: string, point?: Point) {
	return f?.items.find(
		(o) =>
			o.name === name &&
			(!point || (o.line === point.line && o.column === point.column)),
	);
}
export async function query(
	repo: Snapshot,
	path: string,
	name: string,
	point: Point | undefined,
	read: ReadFacts,
	stop: () => boolean,
) {
	const origin = await read(path);
	const o = at(origin, name, point);
	const alias = origin && o ? imported(origin, o) : undefined;
	const canonical =
		alias && !["*", "default"].includes(alias.original) ? alias.original : name;
	const indexed: Candidate[] = [];
	const paths = new Set<string>([path]);
	for (const [file, a] of Object.entries(repo.analysis)) {
		if (family(file) !== family(path)) continue;
		for (const d of a.definitions) {
			if (d.name.split(/::|\./).at(-1) !== canonical) continue;
			paths.add(file);
			indexed.push({
				path: file,
				name: canonical,
				line: d.line,
				column: d.column,
				id: JSON.stringify([file, d.name, d.line, d.column]),
				kind: d.kind,
			});
		}
	}
	const pool: Candidate[] = [];
	const own = origin && o && !o.qualifier ? local(origin, o) : undefined;
	const scoped =
		!!own?.matches.length &&
		own.matches.every((d) => d.kind === "local" && d.owner);
	if (alias)
		for (const s of repo.sites)
			if (
				s.from === path &&
				s.line === alias.line &&
				Object.hasOwn(repo.analysis, s.to)
			)
				paths.add(s.to);
	if (paths.size <= 24 || scoped) {
		for (const file of paths) {
			if (stop() || (scoped && file !== path)) break;
			const f = file === path ? origin : await read(file);
			const members =
				f?.items.filter(
					(d) =>
						(d.name === canonical ||
							(alias?.original === "default" && d.scope === 0)) &&
						(["prototype", "type", "function"].includes(d.role) ||
							(d.role === "local" && d.scope === 0)),
				) ?? [];
			if (members.length) pool.push(...members.map((d) => candidate(file, d)));
			else pool.push(...indexed.filter((d) => d.path === file));
		}
	} else pool.push(...indexed);
	let resolution: Resolution =
		origin && o
			? link(origin, o, pool, repo.sites)
			: { matches: [], confidence: "Unresolved", reason: "No syntax binding" };
	if (
		!resolution.matches.length &&
		indexed.length &&
		resolution.reason !== "Binding declared later"
	)
		resolution = {
			matches: indexed,
			confidence: "Textual",
			reason: "Name only",
		};
	return {
		pool,
		resolution,
		canonical: resolution.matches[0]?.name ?? canonical,
		scoped,
		origin,
	};
}
