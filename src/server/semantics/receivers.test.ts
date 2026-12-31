import { expect, test } from "vitest";
import { callCoverage } from "./coverage";
import { extract } from "./extract";
import { link } from "./link";

test("native block scopes, aliases and pointers keep local types separate", async () => {
	const u = await extract(
		"x.cpp",
		"struct A {void run(){} }; struct B {void run(){} }; void go(){A x; x.run(); { B x; x.run(); } auto &alias=x; alias.run(); auto *p=new B(); p->run(); {auto x=unknown();x.run();}}",
	);
	const edges = link([u], []);
	expect(
		edges
			.filter((e) => u.calls[e.call].name === "run")
			.map((e) => e.target && u.symbols[e.target.index].owner),
	).toEqual(["A", "B", "A", "B", undefined]);
});
test("receiver lookup requires a unique body and visible type", async () => {
	const u = await extract(
		"x.cpp",
		"struct A {void run(int){} void run(double){} }; void go(){A x; x.run(1); missing.run(1);}",
	);
	expect(link([u], []).every((e) => !e.target)).toBe(true);
});
test("Python inherits methods and respects overrides and super", async () => {
	const u = await extract(
		"x.py",
		"class A:\n def run(self): pass\nclass B(A):\n def run(self): super().run()\n def start(self): self.run()",
	);
	expect(
		link([u], []).map((e) => e.target && u.symbols[e.target.index].owner),
	).toEqual(["A", undefined, "B"]);
});
test.each([
	["a.ts", "const x: Worker = make();"],
	["a.js", "const x = new Worker();"],
])("web receiver in %s", async (path, statement) => {
	const u = await extract(
		path,
		`class Worker {run(){} } function start(){${statement} x.run()}`,
	);
	expect(link([u], []).at(-1)?.target?.index).toEqual(1);
});
test("category totals include abstentions and do not promote guesses", async () => {
	const units = await Promise.all([
		extract(
			"a.cpp",
			'#include "b.h"\nvoid go(){Worker w; w.run(); LOG(1); std::move(w); mystery();}',
		),
		extract("b.h", "#define LOG(x) sink(x)\nstruct Worker { void run(){} };"),
	]);
	const edges = link(units, [{ from: "a.cpp", to: "b.h", line: 1 }]);
	expect(callCoverage(units, edges).categories).toEqual({
		internal: 1,
		macro: 1,
		external: 1,
		unknown: 1,
	});
	expect(callCoverage([], []).internalLinkRate).toBeNull();
});
test("a typed local shadows a same-named field", async () => {
	const u = await extract(
		"x.cpp",
		"struct A {void go(){} }; struct B {void go(){} }; struct C {A a; void f(){B a; a.go();}};",
	);
	const target = link([u], [])[0].target;
	expect(target && u.symbols[target.index].owner).toBe("B");
});
test("do not infer an unimported class from a neighboring export", async () => {
	const a = await extract("a.py", "from other import helper\nUnbound.run()");
	const b = await extract("other.py", "class Unbound:\n def run(self): pass");
	expect(
		link([a, b], [{ from: a.path, to: b.path, line: 1 }])[0].target,
	).toBeUndefined();
});
