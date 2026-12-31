import { expect, test } from "vitest";
import { extractFacts, identity } from "./facts";

test("identities distinguish same-line declarations and ignore string/comment examples", async () => {
	const facts = await extractFacts(
		"a.cpp",
		'void f(); void f(){ f(); /* f */ "f"; }',
	);
	const items = facts?.items.filter((o) => o.name === "f") ?? [];
	expect(items.map((o) => o.role)).toEqual(["prototype", "function", "call"]);
	expect(new Set(items.map((o) => identity("a.cpp", o))).size).toBe(3);
	expect(items[2].scope).not.toBe(items[1].scope);
});
