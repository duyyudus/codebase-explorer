import type { Snapshot } from "../../index-model";
import { readText } from "../indexing/source";
import type { SemanticGraph } from "../semantics";

// README and build metadata influence ranking locally. Never include their text in prompts.
// Prefer Markdown, then reStructuredText.
export function overviewPath(repo: Snapshot, scope = "") {
	const base = `${(scope ? `${scope}/` : "").toLowerCase()}readme`;
	for (const extension of [".md", ".rst"]) {
		const path = repo.files.find((p) => p.toLowerCase() === base + extension);
		if (path) return path;
	}
}
export async function overviewText(
	root: string,
	repo: Snapshot,
	scope: string,
) {
	const file = overviewPath(repo, scope);
	if (!file) return "";
	try {
		return (await readText(root, file, 1)).slice(0, 64000);
	} catch {
		return "";
	}
}
export function architecture(
	repo: Snapshot,
	graph: SemanticGraph,
	files: string[],
	readme: string,
	scope: string,
) {
	const callers = new Set(
		graph.edges
			.filter((e) => e.confidence === "Resolved" && e.target)
			.map((e) => e.path),
	);
	const scores = new Map<string, number>();
	const boost = (p: string, n: number) =>
		scores.set(p, (scores.get(p) ?? 0) + n);
	for (const s of repo.sites) {
		boost(s.from, 2);
		boost(s.to, 1);
	}
	for (const { path, target, confidence } of graph.edges) {
		if (!target || confidence !== "Resolved" || target.path === path) continue;
		const cross = path.split("/")[0] !== target.path.split("/")[0];
		boost(path, cross ? 6 : 2);
		boost(target.path, cross ? 12 : 3);
	}
	for (const item of graph.api) boost(item.path, 2);
	for (const group of graph.components)
		boost(group.anchor, Math.sqrt(group.weight) * 4);
	const entry = new Set(
		graph.build.targets.flatMap((t) => (t.entry ? [t.entry] : [])),
	);
	for (const u of graph.units) if (u.entries.length) entry.add(u.path);
	const buckets = new Map<string, { path: string; score: number }[]>();
	const eligible = files.filter(
		(p) => !/(^|\/)(vendor|tests?|third.party|node_modules)\//i.test(p),
	);
	for (const path of eligible.length ? eligible : files) {
		const defs = repo.analysis[path].definitions;
		const parts = path.slice(scope ? scope.length + 1 : 0).split("/");
		parts.pop();
		const name = parts.slice(0, 2).join("/") || ".";
		const score =
			Math.log2(1 + (scores.get(path) ?? 0)) +
			(defs.some((d) => d.name === "main") ? 1 : 0) +
			(entry.has(path) ? 2 : 0) +
			(callers.has(path) ? 4 : 0) -
			(/\.(?:h|hh|hpp|hxx|cuh)$/i.test(path) ? 5 : 0) +
			(/\/(simple|minimal|basic)\./.test(path) && entry.has(path) ? 12 : 0) -
			(/^(scripts|skills)\//.test(path) ? 4 : 0) +
			(/^(src|lib|core)\//.test(path) ? 3 : 0) -
			Math.max(0, parts.length - 2) * 1.5 +
			(defs.some(
				(d) => ["function", "method"].includes(d.kind) && d.endLine > d.line,
			)
				? 5
				: 0) +
			(readme.includes(path) ? 3 : 0);
		const items = buckets.get(name) ?? [];
		items.push({ path, score });
		buckets.set(name, items);
	}
	const groups = [...buckets]
		.map(([name, items]) => {
			items.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
			return {
				name,
				files: items.map((i) => i.path),
				weight: items[0].score + Math.log2(items.length + 1) / 2,
			};
		})
		.sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name));
	// Prefer breadth across packages before adding more siblings.
	const seen = new Set<string>();
	const first: typeof groups = [],
		rest: typeof groups = [];
	for (const g of groups) {
		const key = g.name.split("/")[0];
		(seen.has(key) ? rest : first).push(g);
		seen.add(key);
	}
	return [...first, ...rest.map((g) => ({ ...g, weight: g.weight - 3 }))].sort(
		(a, b) => b.weight - a.weight,
	);
}
