import { expect, test } from "vitest";
import { explanation, impact, indexLinks, trace } from "./architecture";
import { cycles } from "./cycles";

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

test("cycles separate components, preserve self-loops and return evidence through a chosen member", () => {
	const sites = [
		edge("a", "b"),
		edge("b", "a"),
		edge("b", "c"),
		edge("c", "b"),
		edge("c", "d"),
		edge("d", "d"),
		edge("e", "d"),
	];
	const graph = cycles(sites);
	expect(graph.groups).toEqual([["a", "b", "c"], ["d"]]);
	expect(graph.loop("c")).toEqual([edge("c", "b"), edge("b", "c")]);
	expect(graph.loop("d")).toEqual([edge("d", "d")]);
});
test("package cycles can exist without a continuous file cycle", () => {
	const sites = [
		edge("api/a", "db/a"),
		edge("db/b", "api/b"),
		edge("db/b", "db/a"),
	];
	expect(cycles(sites).groups).toEqual([]);
	expect(cycles(sites, true).groups).toEqual([["api", "db"]]);
});
test("deep acyclic chains do not exhaust the stack", () => {
	expect(
		cycles(
			Array.from({ length: 15000 }, (_, i) => edge(String(i), String(i + 1))),
		).groups,
	).toEqual([]);
});
