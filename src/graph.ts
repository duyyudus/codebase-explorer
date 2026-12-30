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
export const stride = width + 56;
export const rowHeight = 40;
export const headerHeight = 49;
const gap = 56;
export type Card = {
	rows: Row[];
	x: number;
	y: number;
	h: number;
	w: number;
	columns: number;
	perColumn: number;
};
type Point = { x: number; mid: number; w: number };
export type Columns = Map<string, { start: number; span: number }>;

// Read each package down a column, then across. A tall package can grow
// beyond the viewport, but the number of columns grows sublinearly.
function dimensions(rows: Row[]) {
	const count = rows.length - 1;
	const columns = Math.max(
		1,
		Math.min(Math.ceil(count / 36), Math.ceil(Math.sqrt(count / 7))),
	);
	const perColumn = Math.ceil(count / columns);
	return {
		rows,
		columns,
		perColumn,
		w: (columns - 1) * stride + width,
		h: headerHeight + 9 + perColumn * rowHeight,
	};
}

export function layout(
	rows: Row[],
	open: Set<string>,
	viewport = 1024,
	pinned?: Columns,
) {
	const groups = new Map<string, Row[]>();
	for (const row of rows) {
		if (visible(row.path, open) !== row.path) continue;
		const key = row.path.split("/")[0];
		const group = groups.get(key) ?? [];
		group.push(row);
		groups.set(key, group);
	}
	const blocks = Array.from(groups.values(), dimensions);
	// Estimate the total footprint, including the gaps around collapsed cards.
	const area = blocks.reduce(
		(sum, b) => sum + b.columns * stride * (b.h + gap),
		0,
	);
	const aspect = Math.max(0.8, Math.min(2, viewport / 740));
	const tracks = Math.max(
		1,
		Math.round(viewport / stride),
		Math.round(Math.sqrt(area * aspect) / stride),
	);
	// Each track stores the bottom of the previous card plus its margin.
	const heights: number[] = [];
	const level = (start: number, span: number) => {
		let y = 0;
		for (let i = start; i < start + span; i++) y = Math.max(y, heights[i] ?? 0);
		return y;
	};
	const cards = blocks.map((block) => {
		const fixed = pinned?.get(block.rows[0].path);
		// Reserve only the original footprint vertically. Extra width pushes right.
		const span = Math.min(block.columns, fixed?.span ?? block.columns);
		let col = fixed?.start ?? 0,
			y = level(col, span);
		if (fixed === undefined) {
			for (let i = 1; i <= tracks - span; i++) {
				const candidate = level(i, span);
				if (candidate < y) {
					col = i;
					y = candidate;
				}
			}
		}
		for (let i = col; i < col + span; i++) heights[i] = y + block.h + gap;
		return { ...block, x: col * stride, y };
	});
	if (pinned) pushRight(cards);
	return cards;
}

// Sweep in original column order. Index occupied vertical intervals in bands
// so a tall map does not require comparing every pair of cards.
function pushRight(cards: Card[]) {
	const bands = new Map<number, Card[]>();
	const step = headerHeight + gap;
	for (const card of [...cards].sort((a, b) => a.x - b.x)) {
		const bottom = card.y + card.h + gap;
		for (let i = Math.floor(card.y / step); i < Math.ceil(bottom / step); i++) {
			const band = bands.get(i) ?? [];
			for (const left of band) {
				if (left.y < bottom && left.y + left.h + gap > card.y)
					card.x = Math.max(card.x, left.x + left.w + gap);
			}
			band.push(card);
			bands.set(i, band);
		}
	}
}

export function assignments(cards: Card[]): Columns {
	return new Map(
		cards.map((c) => [
			c.rows[0].path,
			{ start: c.x / stride, span: c.columns },
		]),
	);
}

export function rowBox(card: Card, i: number) {
	if (!i) return { left: 0, top: 0, w: card.w, height: headerHeight };
	return {
		left: Math.floor((i - 1) / card.perColumn) * stride,
		top: headerHeight + ((i - 1) % card.perColumn) * rowHeight,
		w: width,
		height: rowHeight,
	};
}

export function anchors(cards: Card[]) {
	const points = new Map<string, Point>();
	for (const card of cards)
		card.rows.forEach((row, i) => {
			const b = rowBox(card, i);
			points.set(row.path, {
				x: card.x + b.left,
				mid: card.y + b.top + b.height / 2,
				w: b.w,
			});
		});
	return points;
}

// Internal column gutters line up with the spaces between packages.
// Cross intervening tracks in their nearest clear horizontal gap.
export function route(
	cards: Card[],
	points: Map<string, Point>,
	source: string,
	target: string,
	incoming: boolean,
) {
	const a = points.get(source),
		b = points.get(target);
	if (!a || !b) throw Error("Invisible dependency endpoint");
	const same = a.x === b.x || a.x + a.w === b.x + b.w;
	let side = a.x < b.x ? 1 : -1;
	if (same) side = a.w === b.w ? (incoming ? -1 : 1) : a.x === b.x ? -1 : 1;
	const end = same ? side : -side;
	const pad = incoming ? 22 : 14;
	const x = a.x + (side > 0 ? a.w : 0),
		z = b.x + (end > 0 ? b.w : 0);
	let rail = x + side * pad;
	const finish = z + end * pad;
	let d = `M${x} ${a.mid} H${rail}`;
	if (!same) {
		const direction = Math.sign(finish - rail);
		const startY = (a.mid + b.mid) / 2;
		// Use a separate crossing height per track so a tall card in one
		// column doesn't send the entire line to the top of the repository.
		while (Math.abs(finish - rail) > stride / 2) {
			const center = rail + (direction * stride) / 2;
			let y = startY;
			for (const card of cards) {
				if (center < card.x || center > card.x + card.w) continue;
				const above = card.y - pad,
					below = card.y + card.h + pad;
				if (y > above && y < below) {
					y = y - above < below - y ? above : below;
					break;
				}
			}
			rail += direction * stride;
			d += ` V${y} H${rail}`;
		}
		if (finish !== rail) d += ` V${startY} H${finish}`;
	}
	return `${d} V${b.mid} H${z}`;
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
