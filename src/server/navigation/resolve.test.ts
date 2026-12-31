import { expect, test } from "vitest";
import { extractFacts } from "./facts";
import { local } from "./resolve";

test.each([
	["a.py", "def run(): pass\ndef g(run):\n run()\nrun()"],
	["a.ts", "function run(){}\nfunction g(run: Function){\n run(); }\nrun();"],
	["a.cpp", "void run(){}\nvoid g(int run){\n run; }\nvoid h(){run();}"],
])("nearest scope shadows global in %s", async (path, text) => {
	const f = await extractFacts(path, text);
	if (!f) throw Error();
	for (const line of [3, 4]) {
		const use = f.items.find((o) => o.name === "run" && o.line === line);
		if (!use) throw Error();
		expect(local(f, use)?.matches.map((d) => d.line)).toEqual([
			line === 3 ? 2 : 1,
		]);
	}
});
