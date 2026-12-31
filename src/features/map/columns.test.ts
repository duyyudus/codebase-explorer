import { expect, test } from "vitest";
import { tree } from "../../graph/tree";
import { center, columnAt, position } from "./columns";
import { layout } from "./layout";

test("all columns round trip through the camera, including a short final column", () => {
	const rows = tree(Array.from({ length: 79 }, (_, i) => `src/sub/file${i}`));
	const card = layout(rows, new Set(["src", "src/sub"]))[0];
	card.x = 321;
	card.y = 123;
	for (let index = 1; index < card.rows.length; index++) {
		const { x, y } = center(card, index);
		expect(columnAt(card, x, y)?.index).toBe(index);
	}
	const { x, y } = position(card, card.columns - 1, card.perColumn - 1);
	expect(columnAt(card, x, y)?.index).toBe(card.rows.length - 1);
	expect(columnAt(card, x, y + 40)).toBeUndefined();
	expect(columnAt(card, card.x - 1, y)).toBeUndefined();
	expect(columnAt({ ...card, columns: 1 }, card.x, y)).toBeUndefined();
});
