import { expect, test } from "vitest";
import { tree } from "../../graph/tree";
import { packageColors } from "./package-colors";

test("colliding paths separate independently of layout and loose files", () => {
	const roots = tree([
		"media/a",
		"ui/b",
		"models/c",
		"common/d",
		"src/e",
	]).filter((r) => !r.depth);
	const colors = packageColors(roots);
	expect(new Set(colors.values()).size).toBe(roots.length);
	expect(packageColors([...roots].reverse())).toEqual(colors);
	const withFiles = packageColors([
		...tree(["README.md", "LICENSE"]),
		...roots,
	]);
	for (const [path, color] of colors) expect(withFiles.get(path)).toBe(color);
});

test("distributes all 360 hues before reuse", () => {
	const roots = tree(Array.from({ length: 361 }, (_, i) => String(i)));
	const colors = packageColors(roots);
	expect(colors.size).toBe(361);
	expect(
		new Set(
			[...colors.values()].slice(0, 360).map((color) => color.split(" ")[2]),
		).size,
	).toBe(360);
});
