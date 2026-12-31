import { expect, test } from "vitest";
import { targets } from "./targets";

test("manifest evidence is relative and does not execute build scripts", () => {
	expect(
		targets(
			"app/CMakeLists.txt",
			`# add_library(fake)\nset(TARGET demo)\nadd_executable(\${TARGET} main.cpp)\nadd_library(core STATIC a.cpp)`,
		),
	).toMatchObject([
		{ name: "demo", line: 3, entry: "app/main.cpp" },
		{ kind: "library", name: "core" },
	]);
	expect(targets("package.json", '{"bin":{"run":"bin.js"}}')[0].entry).toBe(
		"bin.js",
	);
	expect(
		targets("pyproject.toml", '[project.scripts]\nrun="app.cli:main"')[0].entry,
	).toBe("app/cli.py");
});
test("literal Node script paths only", () => {
	expect(
		targets(
			"web/package.json",
			JSON.stringify({
				scripts: {
					dev: "tsx src/main.ts --dev",
					test: "node --test",
					other: "node $DYNAMIC.js",
				},
			}),
		),
	).toMatchObject([{ name: "dev", entry: "web/src/main.ts" }]);
});
