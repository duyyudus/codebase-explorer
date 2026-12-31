import { expect, test } from "vitest";
import { syntaxLimit } from "../../syntax";
import { syntax } from "./syntax";

async function tokens(path: string, text: string) {
	const result = await syntax(path, text);
	return result?.[0]?.map(([a, b, k]) => [text.slice(a, b), k]);
}
test("classifies expressions nested in strings", async () => {
	for (const [path, text] of [
		["a.py", 'f"literal {work(23)}"'],
		["a.tsx", "`literal \x24{work(23)}`"],
		["a.js", "`literal \x24{work(23)}`"],
	]) {
		const values = await tokens(path, text);
		expect(values).toContainEqual(["work", "callable"]);
		expect(values).toContainEqual(["23", "number"]);
		expect(
			values?.some(([t, k]) => t.includes("literal") && k === "string"),
		).toBe(true);
	}
});
test("native offsets preserve UTF-16, raw strings and multiline spans", async () => {
	const literal = 'R"x(abc " // def)x"';
	const result = await tokens("a.cpp", `/*😀*/ auto x=${literal};`);
	expect(result).toContainEqual([literal, "string"]);
	expect(result).toContainEqual(["x", "identifier"]);
	expect(await syntax("x.c", "/*hi\r\nthere*/")).toEqual([
		[[0, 4, "comment"]],
		[[0, 7, "comment"]],
	]);
});
test("fallback for unavailable grammar or oversized files", async () => {
	expect(await syntax("x.txt", "hello")).toBeUndefined();
	expect(await syntax("x.cpp", " ".repeat(syntaxLimit + 1))).toBeUndefined();
});
