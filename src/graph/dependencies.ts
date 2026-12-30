import { ancestors, visible } from "./tree";
export type Site = {
	from: string;
	to: string;
	line: number;
	column?: number;
	text?: string;
	inferred?: boolean;
};
export function project(sites: Site[], sel: string, open: Set<string>) {
	const incoming = new Map<string, Site[]>(),
		outgoing = new Map<string, Site[]>();
	const inside = (p: string) => p === sel || p.startsWith(`${sel}/`);
	if (sel)
		for (const site of sites) {
			const from = inside(site.from);
			if (from === inside(site.to)) continue;
			const group = from ? outgoing : incoming;
			const key = visible(from ? site.to : site.from, open);
			const list = group.get(key) ?? [];
			list.push(site);
			group.set(key, list);
		}
	return { incoming, outgoing };
}
// Rank distinct endpoints by total evidence in both directions.
export function neighborhood(
	links: ReturnType<typeof project>,
	sel: string,
	limit = 16,
) {
	const weights = new Map<string, number>();
	for (const group of [links.incoming, links.outgoing]) {
		for (const [path, sites] of group)
			weights.set(path, (weights.get(path) ?? 0) + sites.length);
	}
	const ranked = [...weights.keys()].sort(
		(a, b) =>
			(weights.get(b) ?? 0) - (weights.get(a) ?? 0) || a.localeCompare(b),
	);
	// Keep both directions visible even when many endpoints have equal counts.
	const kept = new Set<string>();
	for (const group of [links.incoming, links.outgoing]) {
		if ([...kept].some((path) => group.has(path))) continue;
		const first = ranked.find((path) => group.has(path));
		if (first && kept.size < limit) kept.add(first);
	}
	for (const path of ranked) {
		if (kept.size >= limit) break;
		kept.add(path);
	}
	const paths = new Set<string>();
	for (const path of [sel, ...kept]) {
		paths.add(path);
		for (const parent of ancestors(path)) paths.add(parent);
	}
	const filter = (group: Map<string, Site[]>) =>
		new Map([...group].filter(([path]) => kept.has(path)));
	return {
		paths,
		hidden: weights.size - kept.size,
		total: weights.size,
		links: {
			incoming: filter(links.incoming),
			outgoing: filter(links.outgoing),
		},
	};
}
