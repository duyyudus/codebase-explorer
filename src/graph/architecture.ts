import type { Site } from "./dependencies";

export type Links = Map<string, Map<string, Site>>;
export function indexLinks(sites: Site[], reverse = false) {
	const links: Links = new Map();
	for (const site of sites) {
		const [from, to] = reverse ? [site.to, site.from] : [site.from, site.to];
		const edges = links.get(from) ?? new Map<string, Site>();
		if (!edges.has(to) || (edges.get(to)?.inferred && !site.inferred))
			edges.set(to, site);
		links.set(from, edges);
	}
	return links;
}

export function within(file: string, path: string) {
	return file === path || file.startsWith(`${path}/`);
}

// Multi-source BFS keeps package queries on continuous file-level paths.
export function trace(links: Links, start: string, end: string) {
	const queue = [...links.keys()].filter((p) => within(p, start));
	const seen = new Set(queue);
	const prev = new Map<string, Site>();
	for (let i = 0; i < queue.length; i++) {
		const edges = links.get(queue[i]);
		if (!edges) continue;
		for (const [to, site] of edges) {
			if (within(to, end)) {
				const path = [site];
				let step = prev.get(site.from);
				while (step) {
					path.push(step);
					step = prev.get(step.from);
				}
				return path.reverse();
			}
			if (seen.has(to)) continue;
			seen.add(to);
			prev.set(to, site);
			queue.push(to);
		}
	}
	return [];
}
