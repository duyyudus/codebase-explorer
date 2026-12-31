import type { Site } from "../../graph/dependencies";
import type { Edge } from "./link";

// Normalize by degree so ubiquitous headers do not absorb the whole repository.
export function components(sites: Site[], edges: Edge[]) {
	const links = new Map<string, Map<string, number>>();
	function add(a: string, b: string, weight: number) {
		if (a === b) return;
		const row = links.get(a) ?? new Map<string, number>();
		row.set(b, Math.min(20, (row.get(b) ?? 0) + weight));
		links.set(a, row);
	}
	for (const { from, to } of sites) {
		add(from, to, 1);
		add(to, from, 1);
	}
	for (const { path, target, confidence } of edges)
		if (target) {
			const weight = confidence === "Resolved" ? 4 : 2;
			add(path, target.path, weight);
			add(target.path, path, weight);
		}
	const strength = new Map(
		[...links].map(([f, row]) => [
			f,
			[...row.values()].reduce((a, b) => a + b, 0),
		]),
	);
	const ranked = [...links].flatMap(([a, row]) =>
		[...row]
			.filter(([b]) => a < b)
			.map(([b, weight]) => ({
				a,
				b,
				weight,
				score:
					weight / Math.sqrt((strength.get(a) ?? 1) * (strength.get(b) ?? 1)),
			})),
	);
	ranked.sort(
		(x, y) =>
			y.score - x.score || x.a.localeCompare(y.a) || x.b.localeCompare(y.b),
	);
	const membership = new Map<string, Set<string>>();
	for (const { a, b, score } of ranked) {
		if (score < 0.2) break;
		const left = membership.get(a) ?? new Set([a]),
			right = membership.get(b) ?? new Set([b]);
		if (left === right || left.size + right.size > 32) continue;
		for (const path of right) left.add(path);
		for (const path of left) membership.set(path, left);
	}
	return [...new Set(membership.values())]
		.map((set) => {
			const files = [...set].sort();
			const internal = files
				.map((path) => ({
					path,
					weight: [...(links.get(path) ?? [])].reduce(
						(sum, [other, w]) => (set.has(other) ? sum + w : sum),
						0,
					),
				}))
				.sort((x, y) => y.weight - x.weight);
			return {
				anchor: internal[0].path,
				files,
				weight: internal.reduce((total, x) => total + x.weight, 0) / 2,
			};
		})
		.sort((a, b) => b.weight - a.weight || a.anchor.localeCompare(b.anchor));
}
