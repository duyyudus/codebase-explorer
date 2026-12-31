import { expect, test } from "vitest";
import { indexLinks, trace } from "./architecture";

const edge = (from: string, to: string) => ({ from, to, line: 1 });
test("trace follows shortest directed paths across real package boundaries", () => {
	const links = indexLinks([
		edge("app/a", "api/a"),
		edge("api/b", "db/a"),
		edge("api/a", "app/a"),
		edge("app2/a", "db/a"),
	]);
	expect(trace(links, "app", "db")).toEqual([]);
	expect(trace(links, "db", "app")).toEqual([]);
	expect(trace(links, "app", "api")).toEqual([edge("app/a", "api/a")]);
});
test("shorter paths win and direct evidence replaces inferred duplicates", () => {
	const links = indexLinks([
		edge("a", "b"),
		edge("b", "c"),
		edge("c", "d"),
		{ ...edge("b", "d"), inferred: true },
		edge("b", "d"),
	]);
	expect(trace(links, "a", "d")).toEqual([edge("a", "b"), edge("b", "d")]);
});

import { explanation, impact } from "./architecture";

test("impact deduplicates diamonds, avoids cycles and excludes the changed subtree", () => {
	const reverse = indexLinks(
		[
			edge("a", "lib/x"),
			edge("b", "lib/y"),
			edge("lib/x", "a"),
			edge("c", "a"),
			edge("c", "b"),
			edge("lib/y", "lib/x"),
			edge("lib2/x", "c"),
		],
		true,
	);
	const affected = impact(reverse, "lib");
	expect([...affected].map(([file, d]) => [file, d.distance])).toEqual([
		["a", 1],
		["b", 1],
		["c", 2],
		["lib2/x", 3],
	]);
	expect(explanation(affected, "c")).toEqual([
		edge("c", "a"),
		edge("a", "lib/x"),
	]);
	expect(impact(reverse, "unrelated").size).toBe(0);
});
