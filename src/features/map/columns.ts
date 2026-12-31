import {
	type Card,
	headerHeight,
	rowBox,
	rowHeight,
	stride,
	width,
} from "./layout";

export const detailZoom = 0.22;

// Follow the map's center, independent of the selected dependency.
export function columnAt(card: Card, x: number, y: number) {
	const dx = x - card.x,
		dy = y - card.y;
	if (card.columns < 2 || dx < 0 || dx >= card.w || dy < 0 || dy >= card.h)
		return;
	const column = Math.floor((dx + (stride - width) / 2) / stride);
	const row = Math.max(0, Math.floor((dy - headerHeight) / rowHeight));
	const index = 1 + column * card.perColumn + row;
	if (index >= card.rows.length || row >= card.perColumn) return;
	return { column, row, index };
}

export function position(card: Card, column: number, row: number) {
	const index = Math.min(
		card.rows.length - 1,
		1 + column * card.perColumn + row,
	);
	return center(card, index);
}

export function center(card: Card, index: number) {
	const box = rowBox(card, index);
	return {
		x: card.x + box.left + width / 2,
		y: card.y + box.top + box.height / 2,
	};
}
