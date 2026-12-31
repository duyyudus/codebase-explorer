import type { Site } from "./dependencies";

export type Step = Site & { original?: Site };
export type Links = Map<string, Map<string, Step>>;
export function indexLinks(sites: Step[], reverse = false) {
	const links: Links = new Map();
	for (const site of sites) {
		const [from, to] = reverse ? [site.to, site.from] : [site.from, site.to];
		const edges = links.get(from) ?? new Map<string, Step>();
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
	const prev = new Map<string, Step>();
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

export type Impact = Map<string, { distance: number; site: Site }>;
// Traverse importers once. Record one next hop per file instead of copying paths.
export function impact(reverse: Links, changed: string): Impact {
	const affected: Impact = new Map();
	const queue = [...reverse.keys()].filter((file) => within(file, changed));
	for (let i = 0; i < queue.length; i++) {
		const to = queue[i];
		const distance = (affected.get(to)?.distance ?? 0) + 1;
		for (const [from, site] of reverse.get(to) ?? []) {
			if (within(from, changed) || affected.has(from)) continue;
			affected.set(from, { distance, site });
			queue.push(from);
		}
	}
	return affected;
}
export function explanation(affected: Impact, file: string) {
	const steps: Site[] = [];
	let step = affected.get(file);
	while (step) {
		steps.push(step.site);
		step = affected.get(step.site.to);
	}
	return steps;
}
