import { expect, test } from "vitest";
import { extractFacts, identity } from "./facts";
import { local } from "./resolve";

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
test("focused native extraction preserves scoped resolution and unicode offsets", async () => {
	const text =
		"/* 😀 */ void send(int x) {}\r\nvoid other() {}\r\nvoid g(int send){ send; }\r\nvoid h(){ send(1); }";
	const full = await extractFacts("a.cpp", text);
	const focused = await extractFacts("a.cpp", text, [], "send");
	if (!full || !focused) throw Error();
	expect(focused.items.length).toBeLessThan(full.items.length);
	const bindings = (facts: typeof full) =>
		facts.items.filter((o) => o.name === "send").map((o) => local(facts, o));
	expect(bindings(focused)).toEqual(bindings(full));
});
test("qualified calls keep receiver declarations and non-native files retain aliases", async () => {
	for (const [file, text] of [
		["a.cpp", "struct A{void go();};void f(){A obj; obj.go();}"],
		["a.py", "from a import go as run\nrun()"],
		["a.ts", "import {go as run} from './lib'; run()"],
	]) {
		expect(await extractFacts(file, text, [], "go")).toEqual(
			await extractFacts(file, text),
		);
	}
});
