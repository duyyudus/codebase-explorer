import { expect, test } from "vitest";
import { extract } from "./extract";
import { link } from "./link";

const deps = [
	{ from: "app.cpp", to: "model.h", line: 1 },
	{ from: "model.h", to: "base.h", line: 1 },
	{ from: "base.h", to: "ops.h", line: 1 },
	{ from: "ops.h", to: "base.h", line: 1 },
];
async function trace(
	code: string,
	derived = "struct Model : public Base { void run(); };",
	base = "struct Base{ void step(int); };",
) {
	return link(
		await Promise.all([
			extract("app.cpp", code),
			extract("model.h", derived),
			extract("base.h", base),
			extract(
				"ops.h",
				"void work(int); static inline int twice(int n){return n*2;}",
			),
			extract("ops.cpp", "void Base::step(int n){} void work(int n){}"),
		]),
		deps,
	);
}
test("follow inherited and transitive declarations, including cyclic headers", async () => {
	const edges = await trace("void Model::run(){step(1); work(2); twice(3);}");
	expect(edges.map((e) => e.target?.path)).toEqual([
		"ops.cpp",
		"ops.cpp",
		"ops.h",
	]);
	expect(edges.every((e) => e.confidence === "Probable")).toBe(true);
});
test("decline local callbacks, wrong arity, external receivers and missing includes", async () => {
	const edges = await trace(
		"void Model::run(){auto step=make(); step(1); work(); x.work(1);}",
	);
	expect(edges.every((e) => !e.target)).toBe(true);
	const files = await Promise.all([
		extract("app.cpp", "void run(){work(1);}"),
		extract("other.cpp", "void work(int n){}"),
	]);
	expect(link(files, [])[0].target).toBeUndefined();
});
test.each([
	"struct Model : Base, Other {};",
	"struct Model : Base { void step(); };",
	"struct Model : Base { Callback step; };",
	"struct Model : Model {};",
])("abstain on hidden or unsupported base members %s", async (d) => {
	expect(
		(await trace("void Model::run(){step(1);}", d))[0].target,
	).toBeUndefined();
});
test("decline same-arity overloads and parameter shadowing", async () => {
	const code = "void Model::run(Callback step){step(1);}";
	expect((await trace(code))[0].target).toBeUndefined();
	const overloaded = await trace(
		"void Model::run(){step(1);}",
		"struct Model : Base {};",
		"struct Base {void step(int); void step(float);};",
	);
	expect(overloaded[0].target).toBeUndefined();
});
