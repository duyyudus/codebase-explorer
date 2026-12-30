import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";
import { coverage } from "../coverage";
import { nativeAnalyzer, type PassTiming } from "./analyzers/native";
import { defaultWorkers, indexRepository } from "./indexer";

async function fixture(data: Record<string, string>) {
	const root = await mkdtemp(join(tmpdir(), "explorer-"));
	for (const [path, source] of Object.entries(data)) {
		const file = join(root, path);
		await mkdir(dirname(file), { recursive: true });
		await writeFile(file, source);
	}
	return root;
}
test("resolves Python package imports, aliases, multiline spans and cycles", async ({
	onTestFinished,
}) => {
	const root = await fixture({
		"src/shop/__init__.py": "from . import cart",
		"src/shop/cart.py":
			"# header\nfrom .payments import (\n charge as pay,\n)\nimport shop as pkg\nclass Cart:\n    async def submit(self): pass",
		"src/shop/payments.py": "from .cart import Cart\ndef charge(): pass",
		"main.py":
			"import shop.cart as c, shop.payments\nfrom shop import cart\nfrom shop.payments import charge",
		"other/cart.py": "raise Exception()",
		"docs/readme.md": "import main",
	});
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	const r = await indexRepository(root);
	expect(r.issues).toEqual([]);
	expect(r.files).toContain("docs/readme.md");
	expect(r.analysis["docs/readme.md"]).toBeUndefined();
	const cart = r.analysis["src/shop/cart.py"];
	expect(cart.definitions.map((d) => [d.name, d.kind, d.line])).toEqual([
		["Cart", "class", 6],
		["submit", "method", 7],
	]);
	expect(cart.imports[0]).toMatchObject({
		line: 2,
		endLine: 4,
		names: ["charge"],
	});
	expect(r.sites.filter((s) => s.from === "main.py").map((s) => s.to)).toEqual([
		"src/shop/cart.py",
		"src/shop/payments.py",
		"src/shop/cart.py",
		"src/shop/payments.py",
	]);
	expect(r.sites).toHaveLength(8);
	expect(r.sites).toContainEqual(
		expect.objectContaining({
			from: "src/shop/cart.py",
			to: "src/shop/payments.py",
			line: 2,
		}),
	);
	expect(r.sites).toContainEqual(
		expect.objectContaining({
			from: "src/shop/payments.py",
			to: "src/shop/cart.py",
			line: 1,
		}),
	);
});
test("ambiguous and broken inputs, nested ignores and links", async ({
	onTestFinished,
}) => {
	const root = await fixture({
		"main.py": "import collision\nimport unknown\nfrom . import invalid",
		"collision.py": "",
		"src/collision.py": "",
		"bad.py": "def broken(:\n pass",
		".gitignore": "ignored/\n*.generated.py\n!/keep.generated.py",
		"ignored/foo.py": "",
		"drop.generated.py": "",
		"keep.generated.py": "",
		"src/.gitignore": "private.py\n!keep.generated.py",
		"src/keep.generated.py": "",
		"src/private.py": "",
		".venv/test.py": "",
	});
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	await symlink(join(root, "ignored"), join(root, "link"), "junction");
	const r = await indexRepository(root);
	expect(r.sites).toEqual([]);
	expect(r.files.filter((f) => f.endsWith(".py")).sort()).toEqual([
		"bad.py",
		"collision.py",
		"keep.generated.py",
		"main.py",
		"src/collision.py",
		"src/keep.generated.py",
	]);
	expect(r.issues.some((i) => i.message.includes("Ambiguous"))).toBe(true);
	expect(r.issues.some((i) => i.path === "bad.py")).toBe(true);
	expect(
		r.issues.filter((i) => i.path === "main.py").map((i) => i.line),
	).toEqual([1, 2, 3]);
});

test("JS and TS imports, re-exports, type aliases, CommonJS and dynamic imports", async ({
	onTestFinished,
}) => {
	const root = await fixture({
		"tsconfig.json":
			'{"compilerOptions":{"baseUrl":".","paths":{"@lib/*":["src/*"]}}}',
		"src/lib.ts":
			"export interface Item {name:string}\nexport const read = () => 1",
		"src/index.tsx":
			'import type {Item} from "@lib/lib"\nexport {read} from "./lib.js"\nexport function App(){return <div/>}',
		"app.jsx": 'import "./src"\nimport("./module.mjs")',
		"module.mjs": "export const foo = 1",
		"main.cjs":
			'const m = require("./src/lib")\nrequire(name)\nrequire("third-party")',
		"py.py": "import app",
	});
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	const r = await indexRepository(root);
	expect(r.analysis["src/lib.ts"].definitions.map((d) => d.name)).toEqual([
		"Item",
		"read",
	]);
	expect(r.analysis["src/index.tsx"].errors).toEqual([]);
	expect(
		r.sites.filter((s) => s.from === "src/index.tsx").map((s) => s.to),
	).toEqual(["src/lib.ts", "src/lib.ts"]);
	expect(r.sites.filter((s) => s.from === "app.jsx").map((s) => s.to)).toEqual([
		"src/index.tsx",
		"module.mjs",
	]);
	expect(
		r.sites.filter((s) => s.from === "main.cjs").map((s) => s.line),
	).toEqual([1]);
	expect(r.sites).toHaveLength(5);
	expect(r.issues.filter((i) => i.path === "main.cjs")).toHaveLength(2);
});
test("C and C++ declarations, header precedence, includes and analysis coverage", async ({
	onTestFinished,
}) => {
	const root = await fixture({
		"lib/main.c":
			'#include "local.h"\n#include <api.h>\nint main(void){return 0;}',
		"lib/local.h": "int f(void);",
		"include/local.h": "int g(void);",
		"include/api.h": "#pragma once",
		"custom/api.h": "#pragma once",
		"lib/x.cpp":
			'#include <string>\n#include "x.hpp"\nint Widget::value(){return 1;}',
		"lib/x.hpp": "namespace ui { class Widget { public: int value(); }; }",
		"lib/broken.ts": "function f( {",
		"lib/big.js": " ".repeat(2 * 1024 * 1024 + 1),
		"lib/info.md": "hello",
	});
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	const r = await indexRepository(root, ["custom"], { maxMiB: 2 });
	expect(
		r.sites.filter((s) => s.from === "lib/main.c").map((s) => s.to),
	).toEqual(["lib/local.h", "custom/api.h"]);
	expect(r.sites.find((s) => s.from === "lib/x.cpp")).toMatchObject({
		to: "lib/x.hpp",
		line: 2,
	});
	expect(r.analysis["lib/x.hpp"].definitions.map((d) => d.name)).toEqual([
		"ui",
		"Widget",
		"value",
	]);
	expect(r.analysis["lib/x.cpp"].definitions[0].name).toBe("Widget::value");
	expect(r.analysis["lib/main.c"].definitions[0].name).toBe("main");
	expect(coverage(r).counts).toEqual({
		Analyzed: 7,
		Skipped: 1,
		Partial: 1,
		"Tree only": 1,
	});
	expect(coverage(r, "lib").total).toBe(7);
});

test("per-file compile paths, guessed and ambiguous headers, CUDA and macro recovery", async ({
	onTestFinished,
}) => {
	const root = await fixture({
		"build/compile_commands.json": JSON.stringify([
			{
				directory: "..",
				file: "src/a.cpp",
				command: 'cc -I"other headers" -Iinclude -c src/a.cpp',
			},
			{
				directory: "..",
				file: "src/b.cpp",
				arguments: ["cc", "/I", "include", "-I", "../outside"],
			},
		]),
		"src/a.cpp":
			'#include "common.h"\n#include "nested.h"\n#include "duplicate.h"\nMY_API void work();',
		"src/b.cpp": "#include <common.h>",
		"include/common.h": "int x;",
		"other headers/common.h": "int y;",
		"lib/sub/nested.h": "int f();",
		"one/duplicate.h": "",
		"two/duplicate.h": "",
		"kernels/add.cu":
			'#include "add.cuh"\n__global__ void add(int* p){p[0]++;}\nvoid run(int* p){add<<<1, 1>>>(p);}',
		"kernels/add.cuh": "#pragma once\n__global__ void add(int* p);",
		"broken.c": '#include "nested.h"\nint broken( {',
	});
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	const r = await indexRepository(root);
	expect(r.buildEntries).toBe(2);
	expect(r.sites).toEqual(
		expect.arrayContaining([
			expect.objectContaining({
				from: "src/a.cpp",
				to: "other headers/common.h",
				line: 1,
			}),
			expect.objectContaining({ from: "src/b.cpp", to: "include/common.h" }),
			expect.objectContaining({
				from: "src/a.cpp",
				to: "lib/sub/nested.h",
				inferred: true,
			}),
			expect.objectContaining({ from: "broken.c", to: "lib/sub/nested.h" }),
			expect.objectContaining({
				from: "kernels/add.cu",
				to: "kernels/add.cuh",
			}),
		]),
	);
	expect(r.sites.some((s) => s.to.endsWith("duplicate.h"))).toBe(false);
	expect(r.issues.some((i) => i.ambiguous)).toBe(true);
	expect(r.analysis["src/a.cpp"].definitions).toContainEqual(
		expect.objectContaining({ name: "work", line: 4 }),
	);
	expect(r.analysis["kernels/add.cu"].definitions.map((d) => d.name)).toEqual([
		"add",
		"run",
	]);
	expect(r.analysis["broken.c"].errors.length).toBeGreaterThan(0);
});

test("optional Clang signatures come only from matching indexed declarations", async ({
	onTestFinished,
}) => {
	const root = await fixture({
		"lib/a.cpp": "int run(int x){return x;}",
		"build/ast.json": JSON.stringify({
			kind: "TranslationUnitDecl",
			inner: [
				{
					kind: "FunctionDecl",
					loc: { file: "lib/a.cpp", line: 1 },
					name: "run",
					type: { qualType: "int (int)" },
				},
			],
		}),
	});
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	const r = await indexRepository(root, [], { clangAst: "build/ast.json" });
	expect(r.analysis["lib/a.cpp"].definitions[0].signature).toEqual("int (int)");
});

test("progress counts supported files, including skipped files, separately from discovery", async ({
	onTestFinished,
}) => {
	const root = await fixture({
		"a.py": "import b",
		"b.py": "pass",
		"notes.md": "hello",
		"big.ts": " ".repeat(1024 * 1024 + 1),
	});
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	const updates: import("../index-model").ScanProgress[] = [];
	const result = await indexRepository(root, [], {
		maxMiB: 1,
		onProgress: (p) => updates.push(p),
	});
	expect([...new Set(updates.map((p) => p.phase))]).toEqual([
		"discover",
		"analyze",
		"resolve",
		"prepare",
	]);
	expect(updates.find((p) => p.phase === "analyze" && p.path)).toMatchObject({
		processed: 0,
		total: 3,
		found: 4,
	});
	expect(updates.at(-1)).toMatchObject({
		phase: "prepare",
		processed: 3,
		total: 3,
		found: 4,
	});
	expect(Object.keys(result.analysis)).toHaveLength(2);
});

test("parallel parsing and refresh match clean scans after edits and deletions", async ({
	onTestFinished,
}) => {
	const root = await fixture({
		"a.py": "import b",
		"b.py": "def f(): pass",
		"main.cpp": '#include "lib.h"',
		"lib.h": "int count();",
		"app.ts": "export const x = 2",
	});
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	const first = await indexRepository(root, [], { workers: 2 });
	expect(first).toEqual(await indexRepository(root));
	await rm(join(root, "b.py"));
	await writeFile(join(root, "lib.h"), "int other();");
	await writeFile(join(root, "new.py"), "import a");
	const refreshed = await indexRepository(root, [], { previous: first });
	expect(refreshed.analysis["a.py"]).toBe(first.analysis["a.py"]);
	expect(refreshed.analysis["lib.h"]).not.toBe(first.analysis["lib.h"]);
	expect(refreshed).toEqual(await indexRepository(root));
	expect(refreshed.sites.some((s) => s.to === "b.py")).toBe(false);
	const different = await indexRepository(root, [], {
		previous: refreshed,
		annotations: ["MY_EXPORT"],
	});
	expect(different.analysis["lib.h"]).not.toBe(refreshed.analysis["lib.h"]);
});

test("large scans reserve four logical processors within the worker limits", () => {
	expect(defaultWorkers(199, 16)).toBe(1);
	expect(defaultWorkers(200, 4)).toBe(1);
	expect(defaultWorkers(200, 8)).toBe(4);
	expect(defaultWorkers(200, 16)).toBe(12);
	expect(defaultWorkers(200, 64)).toBe(16);
});
test("large files start early without changing output order", async ({
	onTestFinished,
}) => {
	const root = await fixture({
		"a.py": "import b",
		"b.py": "import z",
		"z.py": `#${"x".repeat(2 * 1024 * 1024)}`,
	});
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	const starts: { path: string; start: number }[] = [];
	const progress: string[] = [];
	const result = await indexRepository(root, [], {
		workers: 2,
		onTask: (event) => starts.push(event),
		onProgress: (e) => {
			if (e.phase === "analyze" && e.processed === 2 && e.path)
				progress.push(e.path);
		},
	});
	expect(progress).toHaveLength(1);
	expect(starts.sort((a, b) => a.start - b.start).map((t) => t.path)).toEqual([
		"z.py",
		"a.py",
		"b.py",
	]);
	const serial = await indexRepository(root, [], { workers: 1 });
	expect(JSON.stringify(result)).toBe(JSON.stringify(serial));
});

test("native pass tracing preserves results and captures retry costs", () => {
	const events: PassTiming[] = [];
	const source = "LIB_API int f();\nstruct broken {";
	const path = "fixture.h";
	const result = nativeAnalyzer(new Set(), (e) => events.push(e)).analyze(
		source,
		path,
	);
	expect(result).toEqual(nativeAnalyzer().analyze(source, path));
	expect(events.map((e) => e.pass)).toEqual([
		"Original cpp",
		"Normalize",
		"Macro and attribute normalization",
		"C header grammar",
		"C header grammar and annotation normalization",
		"Literal includes",
	]);
	expect(
		events.every((e) => e.ms >= 0 && e.cpuMs >= 0 && e.path === path),
	).toBe(true);
	expect(events[0].errors).toBe(result.rawErrors);
});
