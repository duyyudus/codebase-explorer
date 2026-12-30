import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { sqliteCache } from "../cache/sqlite";
import { indexRepository } from "../indexer";

async function fixture() {
	const temp = await mkdtemp(join(tmpdir(), "edit-"));
	const root = await mkdtemp(join(temp, "src-"));
	const openCache = sqliteCache(join(temp, "cache"));
	const write = (file: string, source: string) =>
		writeFile(join(root, file), source);
	await write("a.py", "import b");
	await write("b.py", "def broken(:");
	await write("c.py", "value=0");
	let previous = await indexRepository(root, [], { openCache });
	async function update(paths?: string[], annotations?: string[]) {
		const reads: string[] = [];
		const old = previous;
		previous = await indexRepository(root, [], {
			previous,
			annotations,
			openCache,
			changedPaths: paths && new Set(paths),
			onTask: ({ path }) => reads.push(path),
		});
		const fresh = await indexRepository(root, [], { annotations });
		expect(JSON.stringify(previous)).toBe(JSON.stringify(fresh));
		return { reads, old, next: previous };
	}
	return {
		root,
		openCache,
		write,
		update,
		cleanup: () => rm(temp, { recursive: true, force: true, maxRetries: 3 }),
	};
}
test("consecutive live edits retain file order and diagnostics, resolve new links and persist", async ({
	onTestFinished,
}) => {
	const f = await fixture();
	onTestFinished(f.cleanup);
	await f.write("a.py", "import c");
	const one = await f.update(["a.py"]);
	expect(one.reads).toEqual(["a.py"]);
	expect(one.next.sites[0].to).toBe("c.py");
	expect(one.next.analysis["b.py"]).toBe(one.old.analysis["b.py"]);
	await f.write("b.py", "import a");
	await f.write("c.py", "import b");
	const two = await f.update(["c.py", "b.py"]);
	expect(two.reads.sort()).toEqual(["b.py", "c.py"]);
	expect(two.next.issues).toHaveLength(0);
	let parsed = 0;
	const reopened = await indexRepository(f.root, [], {
		openCache: f.openCache,
		onTask: ({ reused }) => {
			if (!reused) parsed++;
		},
	});
	expect(reopened).toEqual(two.next);
	expect(parsed).toBe(0);
});
test("missing paths, structural changes, config, scope and manual checks invalidate hints", async ({
	onTestFinished,
}) => {
	const f = await fixture();
	onTestFinished(f.cleanup);
	await rm(join(f.root, "b.py"));
	expect((await f.update(["b.py"])).reads).toHaveLength(2);
	await f.write("b.py", "import c");
	expect((await f.update(["b.py"])).reads).toHaveLength(3);
	await f.write(".gitignore", "b.py");
	expect((await f.update([".gitignore"])).reads).toHaveLength(2);
	expect((await f.update(["a.py"], ["EXPORT"])).reads).toHaveLength(2);
	expect((await f.update()).reads).toHaveLength(2);
});
test("expired inventory catches missed events on the next edit", async ({
	onTestFinished,
}) => {
	const f = await fixture();
	onTestFinished(f.cleanup);
	await f.write("c.py", "import b");
	const now = performance.now();
	const timer = vi.spyOn(performance, "now").mockReturnValue(now + 301000);
	try {
		expect((await f.update(["a.py"])).reads).toHaveLength(3);
	} finally {
		timer.mockRestore();
	}
});
