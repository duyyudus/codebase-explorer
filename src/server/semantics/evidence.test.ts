import { expect, test } from "vitest";
import { python } from "../analyzers/python";
import { scripts } from "../analyzers/scripts";
import { extract } from "./extract";
import { link } from "./link";

test("local lambdas respect scope, parameter shadowing and argument limits", async () => {
	const unit = await extract(
		"a.cpp",
		"void f(){auto fn=[](int x, int y=0){return x+y;}; fn(1); fn(); {auto fn=other; fn(2);} fn(3,4); auto g=[](Callback fn){fn(5);};} void h(){fn(1);}",
	);
	expect(link([unit], []).map((e) => !!e.target)).toEqual([
		true,
		false,
		false,
		true,
		false,
		false,
	]);
});
test("callable field uses string evidence, not a guess between overlapping overloads", async () => {
	const unit = await extract(
		"a.cpp",
		'struct Op { int operator()(int x,const char *s,int n=0){return x;} int operator()(int x,int n=0){return x;} }; struct A { Op op; void go(){op(1,"a"); op(1,n); op(1);} };',
	);
	const edges = link([unit], []);
	expect(
		edges.map((e) => e.target && unit.symbols[e.target.index].parameters?.min),
	).toEqual([2, undefined, 1]);
});
test("a header fragment requires consistent enclosing macro definitions", async () => {
	const fragment = await extract("body.inc.cpp", "void f(){APPLY(1);}");
	fragment.path = "body.inc";
	const a = await extract(
		"a.cpp",
		'#define APPLY(x) run(x)\n#include "body.inc"\n#undef APPLY',
	);
	const b = await extract("b.cpp", '#include "body.inc"');
	const site = { from: "a.cpp", to: "body.inc", line: 2 };
	expect(link([fragment, a], [site])[0].category).toBe("macro");
	expect(
		link([fragment, a, b], [site, { ...site, from: "b.cpp" }])[0].category,
	).toBe("unknown");
	expect(link([fragment, a], [{ ...site, line: 4 }])[0].category).toBe(
		"unknown",
	);
});
test("external import evidence respects local modules and masked built-ins", async () => {
	const path = "a.ts",
		source = "import {expect} from 'vitest';\nexpect(x);";
	const unit = await extract(path, source);
	const analysis = { [path]: scripts.analyze(source, path) };
	expect(link([unit], [], undefined, analysis)[0].category).toBe("external");
	expect(
		link(
			[unit],
			[{ from: path, to: "local.ts", line: 1 }],
			undefined,
			analysis,
		)[0].category,
	).toBe("unknown");
	const py = "import numpy as np\ndef f(len):\n return len(np.zeros(3))";
	const u = await extract("x.py", py);
	expect(
		link([u], [], undefined, { "x.py": python.analyze(py, "x.py") }).map(
			(e) => e.category,
		),
	).toEqual(["unknown", "external"]);
});
