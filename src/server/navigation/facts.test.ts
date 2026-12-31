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
test("reuse the selected C header recovery and preserve name offsets", async () => {
	const text = "LIB_API void new(int class);";
	const facts = await extractFacts("api.h", text, [
		"C header grammar and annotation normalization",
	]);
	expect(facts?.items.find((o) => o.name === "new")).toMatchObject({
		role: "prototype",
		column: 14,
	});
});
