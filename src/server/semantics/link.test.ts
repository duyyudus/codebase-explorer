import { expect, test } from "vitest";
import { extract } from "./extract";
import { link } from "./link";

test("visible prototypes link to bodies, ambiguous and unknown calls abstain", async () => {
	const files = await Promise.all([
		extract("x.cpp", "void run(){go(1); unbound.go(1); missing();}"),
		extract("a.h", "void go(int);"),
		extract("a.cpp", "void go(int x){}"),
	]);
	const deps = [{ from: "x.cpp", to: "a.h", line: 1 }];
	expect(link(files, deps).map((e) => e.confidence)).toEqual([
		"Probable",
		"Unresolved",
		"Unresolved",
	]);
	expect(
		link([...files, await extract("b.cpp", "void go(int x){}")], deps)[0]
			.confidence,
	).toBe("Ambiguous");
	expect(files[0].calls[0]).toMatchObject({ caller: 0, line: 1, column: 12 });
});
test.each([
	[
		"app.py",
		"from lib import go as run\nrun()\nhide()",
		"lib.py",
		"def go(): pass\ndef hide(): pass",
	],
	[
		"app.ts",
		"import {go as run} from './lib'; run(); hide()",
		"lib.ts",
		"export function go(){} export function hide(){}",
	],
	[
		"app.js",
		"import * as lib from './lib'; lib.go(); hide()",
		"lib.js",
		"export function go(){} export function hide(){}",
	],
])("only link imported names in %s", async (from, body, to, lib) => {
	const units = await Promise.all([extract(from, body), extract(to, lib)]);
	expect(
		link(units, [{ from, to, line: 1 }]).map((e) => e.target?.path),
	).toEqual([to, undefined]);
});
test("default arguments through intermediate headers", async () => {
	const files = await Promise.all([
		extract("app.cpp", "void main(){go(1);}"),
		extract("api.h", "void go(int, bool flag=false);"),
		extract("lib.cpp", "void go(int x,bool flag){}"),
	]);
	expect(
		link(files, [
			{ from: "app.cpp", to: "wrap.h", line: 1 },
			{ from: "wrap.h", to: "api.h", line: 1 },
		])[0].target?.path,
	).toBe("lib.cpp");
});
