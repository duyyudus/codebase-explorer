import { expect, test } from "vitest";
import { tree } from "../../graph/tree";
import { captureFold, placeFold } from "./fold";
import { type Card, gap, layout, stride } from "./layout";

function separated(a: Card, b: Card) {
	return (
		a.x + a.w + gap <= b.x ||
		b.x + b.w + gap <= a.x ||
		a.y + a.h + gap <= b.y ||
		b.y + b.h + gap <= a.y
	);
}

test("a wide lower neighbor carries the next card down with it", () => {
	const rows = tree([
		"a",
		...Array.from({ length: 50 }, (_, i) => `common/${i}`),
		"c",
		"d",
		...Array.from({ length: 50 }, (_, i) => `wide/${i}`),
		"f",
		"g",
		"h",
		"i",
	]);
	const initial = layout(rows, new Set(), 4 * stride);
	const before = placeFold(
		rows,
		new Set(["wide"]),
		captureFold(initial, "wide"),
	);
	const after = placeFold(
		rows,
		new Set(["wide", "common"]),
		captureFold(before, "common"),
	);
	const coords = ({ x, y }: Card) => [x, y];
	expect(coords(after[4])).not.toEqual(coords(before[4]));
	for (const [i, card] of after.entries()) {
		if (i === 8) {
			expect(card.x).toBe(before[i].x);
			expect(card.y).toBe(after[4].y + after[4].h + gap);
		} else if (before[i].x > before[1].x) {
			expect(coords(card)).toEqual([before[i].x + stride, before[i].y]);
		} else if (i === 1 || separated(before[i], after[1]))
			expect(coords(card)).toEqual(coords(before[i]));
		for (const other of after.slice(i + 1))
			expect(separated(card, other)).toBe(true);
	}
	const restored = placeFold(
		rows,
		new Set(["wide"]),
		captureFold(after, "common"),
	);
	expect(restored.map(coords)).toEqual(before.map(coords));
});

test("a displaced package expands from its current location", () => {
	const rows = tree(
		["left", "right"].flatMap((name) =>
			Array.from({ length: 50 }, (_, i) => `${name}/${i}`),
		),
	);
	const initial = layout(rows, new Set(), 2 * stride);
	const before = placeFold(
		rows,
		new Set(["left"]),
		captureFold(initial, "left"),
	);
	expect(before[1].x).toBe(2 * stride);
	const after = placeFold(
		rows,
		new Set(["left", "right"]),
		captureFold(before, "right"),
	);
	expect(after[1]).toMatchObject({ x: before[1].x, y: before[1].y });
	expect(after[0]).toEqual(before[0]);
});

test("opening src then cmake keeps the bottom row together without a vertical gap", () => {
	const files = Array.from({ length: 51 }, (_, i) => {
		if (i === 10) return Array.from({ length: 14 }, (_, j) => `cmake/${j}`);
		if (i === 45) return Array.from({ length: 72 }, (_, j) => `src/${j}`);
		return [i === 46 ? "tests/file" : `file${i}`];
	}).flat();
	const rows = tree(files);
	const initial = layout(rows, new Set(), 9 * stride);
	const before = placeFold(rows, new Set(["src"]), captureFold(initial, "src"));
	const after = placeFold(
		rows,
		new Set(["src", "cmake"]),
		captureFold(before, "cmake"),
	);
	const src = after[45];
	// Three short cards from the cmake column can fit before src.
	const cmake = after[10];
	const step = initial[0].h + gap;
	expect(src.y).toBeLessThanOrEqual(cmake.y + cmake.h + gap + 3 * step);
	for (let i = 46; i <= 50; i++) {
		expect(before[i].x).toBe(initial[i].x + stride);
		expect(before[i].y).toBe(initial[i].y);
	}
	expect(after[46]).toEqual(before[46]);
	expect(after[10]).toMatchObject({ x: initial[10].x, y: initial[10].y });
	for (const [i, card] of after.entries()) {
		if (separated(before[i], after[10])) expect(card).toEqual(before[i]);
		for (const other of after.slice(i + 1))
			expect(separated(card, other)).toBe(true);
	}
});

test("app pushes its entire column down in order and pulls it back on collapse", () => {
	const rows = tree([
		"left",
		"app/CMakeLists.txt",
		"app/download.cpp",
		"app/llama.cpp",
		"right",
		"a",
		"common/file",
		"b",
		"c",
		"example.run",
		"d",
		"e",
		"Makefile",
		"f",
		"g",
		"requirements.txt",
		"h",
		"i",
		"vendor/file",
		"j",
	]);
	const initial = layout(rows, new Set(), stride * 3);
	const expanded = placeFold(
		rows,
		new Set(["app"]),
		captureFold(initial, "app"),
	);
	const growth = expanded[1].h - initial[1].h;
	for (const [i, card] of expanded.entries()) {
		const original = initial[i];
		const below = original.x === initial[1].x && original.y > initial[1].y;
		expect(card.x).toBe(original.x);
		expect(card.y).toBe(original.y + (below ? growth : 0));
		if (below) expect(card.y).toBe(expanded[i - 3].y + expanded[i - 3].h + gap);
	}
	const restored = placeFold(rows, new Set(), captureFold(expanded, "app"));
	expect(restored).toEqual(initial);
});

test("common shifts every card to its right by two columns and restores existing gaps", () => {
	const rows = tree(
		Array.from({ length: 18 }, (_, i) =>
			i === 7
				? Array.from({ length: 90 }, (_, j) => `common/file${j}`)
				: [`file${i}`],
		).flat(),
	);
	const initial = layout(rows, new Set(), 6 * stride);
	initial[11].x += stride;
	const expanded = placeFold(
		rows,
		new Set(["common"]),
		captureFold(initial, "common"),
	);
	const common = initial[7];
	expect(expanded[7].w - common.w).toBe(2 * stride);
	for (const [i, card] of expanded.entries()) {
		const { x, y } = initial[i];
		const right = x > common.x && y >= common.y;
		expect(card.x).toBe(x + (right ? 2 * stride : 0));
		if (x !== common.x || y <= common.y) expect(card.y).toBe(y);
		for (const other of expanded.slice(i + 1))
			expect(separated(card, other)).toBe(true);
	}
	expect(placeFold(rows, new Set(), captureFold(expanded, "common"))).toEqual(
		initial,
	);
});

test("any collapse order restores the layout of the remaining packages", () => {
	const packages = ["src", "common", "app"];
	const rows = tree(
		Array.from({ length: 20 }, (_, i) => {
			const name = (
				{ 0: "src", 5: "common", 1: "app" } as Record<number, string>
			)[i];
			return name
				? Array.from(
						{ length: name === "app" ? 3 : 50 },
						(_, j) => `${name}/${j}`,
					)
				: [`file${i}`];
		}).flat(),
	);
	const initial = layout(rows, new Set(), 4 * stride);
	function run(paths: string[]) {
		const open = new Set<string>();
		let cards = initial;
		let fold: ReturnType<typeof captureFold> | undefined;
		for (const path of paths) {
			if (open.has(path)) open.delete(path);
			else open.add(path);
			fold = captureFold(cards, path, "", fold);
			cards = placeFold(rows, open, fold);
		}
		return cards.map(({ x, y }) => [x, y]);
	}
	const orders = packages.flatMap((first) => {
		const rest = packages.filter((p) => p !== first);
		return [
			[first, ...rest],
			[first, ...rest.reverse()],
		];
	});
	for (const expanded of orders) {
		for (const collapsed of orders) {
			for (let n = 1; n <= 3; n++) {
				const closed = collapsed.slice(0, n);
				const remaining = expanded.filter((p) => !closed.includes(p));
				expect(
					run([...expanded, ...closed]),
					`${expanded} closing ${closed}`,
				).toEqual(run(remaining));
			}
		}
	}
});
