import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, test, vi } from "vitest";
import { indexRepository } from "../indexer";
import { sqliteCache } from "./sqlite";

async function setup() {
	const root = await mkdtemp(join(tmpdir(), "explorer-src-"));
	const directory = await mkdtemp(join(tmpdir(), "explorer-db-"));
	const cleanup = async () => {
		for (const p of [root, directory])
			await rm(p, { recursive: true, force: true });
	};
	const openCache = sqliteCache(directory);
	await writeFile(join(root, "app.py"), "import lib");
	return { root, directory, cleanup, openCache };
}
test("SQLite survives reopen and checks content, root, version and annotations", async ({
	onTestFinished,
}) => {
	const { root, directory, cleanup, openCache } = await setup();
	onTestFinished(cleanup);
	const first = await indexRepository(root, [], { openCache });
	const entry = first.analysis["app.py"];
	const scope = { root, annotations: [], analyzerVersion: 1 };
	for (const change of [
		{},
		{ root: `${root}-other` },
		{ analyzerVersion: 2 },
		{ annotations: ["EXPORT"] },
	]) {
		const cache = await sqliteCache(directory)({ ...scope, ...change });
		try {
			expect(await cache.get("app.py", entry.sourceHash ?? "")).toEqual(
				Object.keys(change).length ? undefined : entry,
			);
			expect(await cache.get("app.py", "changed")).toBeUndefined();
		} finally {
			cache.close?.();
		}
	}
});
test("a damaged row is reparsed and an inaccessible database falls back to memory", async ({
	onTestFinished,
}) => {
	const { root, directory, cleanup, openCache } = await setup();
	onTestFinished(cleanup);
	const first = await indexRepository(root, [], { openCache });
	const db = new DatabaseSync(join(directory, (await readdir(directory))[0]));
	db.exec("UPDATE files SET payload='broken'");
	db.close();
	expect(await indexRepository(root, [], { openCache })).toEqual(first);
	const blocked = join(directory, "blocked");
	await writeFile(blocked, "file");
	const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
	try {
		expect(
			await indexRepository(root, [], { openCache: sqliteCache(blocked) }),
		).toEqual(first);
		expect(warning).toHaveBeenCalled();
	} finally {
		warning.mockRestore();
	}
});

test("restarts reuse unchanged imports and rebuild links across edits and deletions", async ({
	onTestFinished,
}) => {
	const { root, directory, cleanup, openCache } = await setup();
	onTestFinished(cleanup);
	const library = join(root, "lib.py");
	const changed: string[] = [];
	async function restart() {
		changed.length = 0;
		const result = await indexRepository(root, [], {
			openCache,
			onTask: ({ path, reused }) => {
				if (!reused) changed.push(path);
			},
		});
		expect(result).toEqual(await indexRepository(root));
		return result;
	}
	await restart();
	expect(changed).toEqual(["app.py"]);
	await writeFile(library, "x=1");
	expect((await restart()).sites).toHaveLength(1);
	expect(changed).toEqual(["lib.py"]);
	await restart();
	expect(changed).toEqual([]);
	await writeFile(library, "x=2");
	await restart();
	expect(changed).toEqual(["lib.py"]);
	await rm(library);
	expect((await restart()).sites).toHaveLength(0);
	expect(changed).toEqual([]);
	const db = new DatabaseSync(join(directory, (await readdir(directory))[0]));
	try {
		expect(db.prepare("SELECT path FROM files").all()).toEqual([
			{ path: "app.py" },
		]);
	} finally {
		db.close();
	}
});
