import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { indexRepository } from "../indexer";
import { semantics } from "./index";

test("semantic cache reuses unchanged files and relinks edits and deletions", async () => {
	const root = await mkdtemp(join(tmpdir(), "phase9-"));
	const cache = await mkdtemp(join(tmpdir(), "phase9-cache-"));
	const path = join(root, "api.py");
	try {
		await writeFile(path, "def run(): pass");
		await writeFile(join(root, "app.py"), "from api import run\nrun()");
		const scan = async () =>
			semantics(root, await indexRepository(root, [], { workers: 1 }), cache);
		const first = await scan();
		expect(first.stats.parsed).toBe(2);
		expect(first.edges[0].target?.path).toBe("api.py");
		const warm = await scan();
		expect(warm.stats.hits).toBe(2);
		expect(warm.edges).toEqual(first.edges);
		await writeFile(path, "def other(): pass");
		const edit = await scan();
		expect(edit.stats.parsed).toBe(1);
		expect(edit.edges[0].target).toBeUndefined();
		await rm(path);
		expect((await scan()).units.map((u) => u.path)).toEqual(["app.py"]);
	} finally {
		for (const dir of [cache, root])
			await rm(dir, { recursive: true, force: true });
	}
});
