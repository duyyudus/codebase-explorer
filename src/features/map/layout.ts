import { type Row, visible } from "../../graph/tree";
export const width = 260;
export const stride = width + 56;
export const rowHeight = 40;
export const headerHeight = 49;
export const gap = 56;
export type Position = {
	x: number;
	y: number;
};
export type Card = Position & {
	rows: Row[];
	h: number;
	w: number;
	columns: number;
	perColumn: number;
};
export type Point = { x: number; mid: number; w: number };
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

export function measure(rows: Row[], open: Set<string>) {
	const groups = new Map<string, Row[]>();
	for (const row of rows) {
		if (visible(row.path, open) !== row.path) continue;
		const key = row.path.split("/")[0];
		const group = groups.get(key) ?? [];
		group.push(row);
		groups.set(key, group);
	}
	return Array.from(groups.values(), dimensions);
}
export function layout(
	rows: Row[],
	open: Set<string>,
	viewport = 1024,
	pinned?: Columns,
) {
	const blocks = measure(rows, open);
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
export function pushRight(cards: Card[], shift?: (card: Card) => number) {
	const bands = new Map<number, Card[]>();
	const step = headerHeight + gap;
	for (const card of [...cards].sort((a, b) => a.x - b.x)) {
		card.x += shift?.(card) ?? 0;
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
