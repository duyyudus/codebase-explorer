import { expect, test } from "vitest";
import { codeOnly } from "../../symbols";
import { highlight } from "./highlight";

test("multiline comments and strings keep their styling across visible line boundaries", () => {
	for (const [path, keyword] of [
		["a.tsx", "const"],
		["a.cu", "int"],
		["x.cpp", "auto"],
	]) {
		const code = codeOnly(
			`/* first\nsecond */ ${keyword} x = "demo" + 42;`,
			path,
			true,
		);
		expect(
			[...highlight(code.split("\n")[1], path)].map((t) => t.kind),
		).toEqual(["comment", "keyword", "identifier", "string", "number"]);
	}
});
