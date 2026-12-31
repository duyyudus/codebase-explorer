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
test.each([
	[
		"x.cpp",
		"struct Model{void load(){} void load(int x){} }; struct Config{void load(){} }; void init(){Model m; m.load(1);}",
	],
	[
		"x.ts",
		"class Model{load(x:number){}} class Config{load(){}} const m: Model = new Model(); m.load(1);",
	],
	[
		"x.py",
		"class Model:\n def load(self,x): pass\nclass Config:\n def load(self): pass\nm=Model()\nm.load(1)",
	],
])("filter by receiver and argument count in %s", async (path, text) => {
	const f = await extractFacts(path, text);
	const call = f?.items.find((o) => o.name === "load" && o.qualifier === "m");
	if (!f || !call) throw Error();
	const pool = f.items
		.filter((d) => d.role === "function")
		.map((d) => candidate(path, d));
	const r = link(f, call, pool, []);
	expect(r.matches.map((d) => d.owner)).toEqual(["Model"]);
	expect(r.confidence).toBe("Probable");
});
test("do not guess between equal-arity overloads or invent a missing binding", async () => {
	const f = await extractFacts(
		"api.cpp",
		"void send(int x){} void send(float x){} void test(){send(1); unknown();}",
	);
	if (!f) throw Error();
	const pool = f.items
		.filter((d) => d.role === "function")
		.map((d) => candidate(f.path, d));
	const calls = f.items.filter((d) => d.role === "call");
	expect(calls.map((o) => link(f, o, pool, []).confidence)).toEqual([
		"Ambiguous",
		"Unresolved",
	]);
});
