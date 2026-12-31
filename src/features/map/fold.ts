import type { Row } from "../../graph/tree";
import { type Card, gap, measure, pushRight, stride, width } from "./layout";

type Bounds = Pick<Card, "x" | "y" | "w" | "h">;
export type Fold = {
	focusPath: string;
	baseline: Map<string, Bounds>;
	order: string[];
};

export function captureFold(
	cards: Card[],
	path: string,
	focusPath = "",
	previous?: Fold | null,
): Fold {
	const prior = previous?.focusPath === focusPath ? previous : null;
	const baseline =
		prior?.baseline ??
		new Map(
			cards.map(({ rows, x, y, w, h }) => [rows[0].path, { x, y, w, h }]),
		);
	// Once a package returns to its starting dimensions, reopening it counts
	// as a new expansion after the packages that are still open.
	const changed = new Set<string>();
	for (const card of cards) {
		const name = card.rows[0].path;
		const start = baseline.get(name);
		if (start && (card.w !== start.w || card.h !== start.h)) changed.add(name);
	}
	const order = prior?.order.filter((name) => changed.has(name)) ?? [];
	const root = path.split("/")[0];
	if (!order.includes(root)) order.push(root);
	return { focusPath, baseline, order };
}

// Translate the whole row by the change in width, including any existing gaps.
// A newly covered row needs the full extra width. Release it on shrink.
function rowShift(
	card: Card,
	active: Card,
	previous: { w: number; h: number },
) {
	if (card.x <= active.x || card.y + card.h + gap <= active.y) return 0;
	const extra = (size: { w: number; h: number }) =>
		card.y < active.y + size.h + gap ? size.w - width : 0;
	return extra(active) - extra(previous);
}

// Follow the stack below the header in its original order. A wide card
// bridges columns, so respect the highest occupied bottom across its span.
function stackBelow(cards: Card[], active: Card, previousHeight: number) {
	const bottoms = new Map<number, { before: number; after: number }>();
	for (const card of [...cards].sort((a, b) => a.y - b.y)) {
		// Only the header column owns the stack. Widening moves neighbors sideways.
		const end = card.x + (card === active ? width : card.w);
		const top = card.y;
		let floor = 0;
		let follows = false;
		for (let x = card.x; x < end; x += stride) {
			const above = bottoms.get(x);
			if (!above) continue;
			floor = Math.max(floor, above.after);
			if (above.before === top && above.before !== above.after) follows = true;
		}
		if (card !== active) card.y = follows ? floor : Math.max(top, floor);
		const before = top + (card === active ? previousHeight : card.h) + gap;
		const after = card.y + card.h + gap;
		for (let x = card.x; x < end; x += stride)
			bottoms.set(x, { before, after });
	}
}

export function placeFold(rows: Row[], open: Set<string>, fold: Fold): Card[] {
	// Reapply only the size changes that still exist. Subtracting a previous
	// shift is unreliable once a later fold has changed which rows intersect.
	const resized = new Map<string, { card: Card; w: number; h: number }>();
	const cards = measure(rows, open).map((block) => {
		const name = block.rows[0].path;
		const start = fold.baseline.get(name);
		const card = { ...block, x: 0, y: 0, ...start };
		if (card.w !== block.w || card.h !== block.h)
			resized.set(name, { card, w: block.w, h: block.h });
		return card;
	});
	for (const name of fold.order) {
		const change = resized.get(name);
		const previous = fold.baseline.get(name);
		if (!change || !previous) continue;
		const { card: active, w, h } = change;
		active.w = w;
		active.h = h;
		stackBelow(cards, active, previous.h);
		pushRight(cards, (card) => rowShift(card, active, previous));
	}
	return cards;
}
