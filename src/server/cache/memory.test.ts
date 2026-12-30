import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { indexRepository } from "../indexer";
import { memoryCache } from "./memory";

test("cache scope excludes other roots, versions and Clang enrichment", async ({
	onTestFinished,
}) => {
	const root = await mkdtemp(join(tmpdir(), "cache-"));
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	await writeFile(join(root, "app.py"), "import lib");
	const scope = { root, annotations: [], analyzerVersion: 2 };
	const first = await indexRepository(root, [], {
		openCache: () => memoryCache(scope),
	});
	expect((await memoryCache(scope, first)).warm).toBe(true);
	for (const change of [
		{ root: `${root}2` },
		{ analyzerVersion: 3 },
		{ annotations: ["EXPORT"] },
	]) {
		expect((await memoryCache({ ...scope, ...change }, first)).warm).toBe(
			false,
		);
	}
	const enriched = await indexRepository(root, [], {
		previous: first,
		clangAst: "missing.json",
		openCache: () => {
			throw Error("must bypass cache");
		},
	});
	expect(enriched.analysis["app.py"]).not.toBe(first.analysis["app.py"]);
	expect((await memoryCache(scope, enriched)).warm).toBe(false);
});
test("an unchanged importer resolves newly discovered files and tolerates read misses", async ({
	onTestFinished,
}) => {
	const root = await mkdtemp(join(tmpdir(), "cache-"));
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	await writeFile(join(root, "app.py"), "import lib");
	const first = await indexRepository(root);
	expect(first.sites).toHaveLength(0);
	await writeFile(join(root, "lib.py"), "x = 1");
	const next = await indexRepository(root, [], { previous: first });
	expect(next.analysis["app.py"]).toBe(first.analysis["app.py"]);
	expect(next.sites).toMatchObject([{ from: "app.py", to: "lib.py" }]);
	const fallback = await indexRepository(root, [], {
		openCache: () => ({
			warm: true,
			get: async () => {
				throw Error("unavailable");
			},
			publish() {},
		}),
	});
	expect(fallback).toEqual(next);
});
