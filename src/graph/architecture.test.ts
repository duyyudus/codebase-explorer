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
