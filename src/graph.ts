export type Site = {
	from: string;
	to: string;
	line: number;
	column?: number;
	text?: string;
	inferred?: boolean;
};
export type Row = { path: string; depth: number; count: number };
export function ancestors(path: string) {
	const parts = path.split("/");
	return parts.slice(1).map((_, i) => parts.slice(0, i + 1).join("/"));
}
export function visible(path: string, open: Set<string>) {
	return ancestors(path).find((p) => !open.has(p)) ?? path;
}
export function tree(files: string[]) {
	const counts = new Map<string, number>();
	for (const file of files) {
		for (const p of ancestors(file)) counts.set(p, (counts.get(p) ?? 0) + 1);
		counts.set(file, 0);
	}
	return Array.from(counts, ([path, count]) => ({
		path,
		count,
		depth: ancestors(path).length,
	}));
}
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
export const width = 260;
export type Card = { rows: Row[]; x: number; y: number; h: number };
export function layout(rows: Row[], open: Set<string>) {
	const cards: Card[] = [];
	let y = 0;
	const groups = new Map<string, Row[]>();
	for (const row of rows) {
		if (visible(row.path, open) !== row.path) continue;
		const root = row.path.split("/")[0];
		const children = groups.get(root) ?? [];
		children.push(row);
		groups.set(root, children);
	}
	for (const group of groups.values()) {
		const col = cards.length % 3;
		if (!col && cards.length)
			y += Math.max(...cards.slice(-3).map((c) => c.h)) + 66;
		cards.push({
			rows: group,
			x: col * (width + 72),
			y,
			h: 58 + 40 * (group.length - 1),
		});
	}
	return cards;
}
// Run through the column gutters and the gap above the lower card.
export function route(
	cards: Card[],
	source: string,
	target: string,
	incoming: boolean,
) {
	function point(path: string) {
		const card = cards.find((c) => c.rows.some((r) => r.path === path));
		if (!card) throw Error(`Invisible endpoint ${path}`);
		const index = card.rows.findIndex((r) => r.path === path);
		return {
			x: card.x,
			y: card.y,
			mid: card.y + (index ? 29 + 40 * index : 25),
		};
	}
	const a = point(source),
		b = point(target);
	const side = a.x === b.x ? (incoming ? -1 : 1) : a.x < b.x ? 1 : -1;
	const end = a.x === b.x ? side : -side;
	const x = a.x + (side > 0 ? width : 0),
		z = b.x + (end > 0 ? width : 0);
	const gap = incoming ? 26 : 14;
	const via =
		a.x === b.x ? "" : ` V${Math.max(a.y, b.y) - gap} H${z + end * gap}`;
	return (
		"M" +
		x +
		" " +
		a.mid +
		" H" +
		(x + side * gap) +
		via +
		" V" +
		b.mid +
		" H" +
		z
	);
}
