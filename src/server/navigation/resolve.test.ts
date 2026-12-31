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

import { link } from "./link";
import { candidate } from "./resolve";

test.each([
	["py", "from api import work as run\nrun()"],
	["ts", "import {work as run} from './api';\nrun()"],
])("follow named %s import aliases", async (ext, text) => {
	const f = await extractFacts(`main.${ext}`, text);
	const dep = await extractFacts(
		`api.${ext}`,
		ext === "py" ? "def work(): pass" : "export function work(){}",
	);
	if (!f || !dep) throw Error();
	const d = candidate(dep.path, dep.items[0]);
	const r = link(
		f,
		f.items[f.items.length - 1],
		[d, { ...d, path: "other" }],
		[{ from: f.path, to: dep.path, line: 1 }],
	);
	expect(r.matches).toEqual([d]);
});
test("qualified namespace beats another same-name function", async () => {
	const f = await extractFacts(
		"a.cpp",
		"namespace A{ void run(){} } namespace B{ void run(){} } void g(){ B::run(); }",
	);
	if (!f) throw Error();
	const pool = f.items
		.filter((d) => d.role === "function")
		.map((d) => candidate(f.path, d));
	expect(
		link(f, f.items[f.items.length - 1], pool, []).matches.map((d) => d.owner),
	).toEqual(["B"]);
});
