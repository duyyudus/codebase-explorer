import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { indexRepository } from "../indexer";
import { generate } from "./generate";
import { savedOverview } from "./saved";

test("persistent reuse invalidates edited branches, model changes and ancestors", async () => {
	const root = await mkdtemp(join(tmpdir(), "explain-test-"));
	const directory = await mkdtemp(join(tmpdir(), "explain-cache-"));
	try {
		const write = (file: string, value: number) =>
			writeFile(join(root, file), `def run():\n    return ${value}\n`);
		await write("a.py", 1);
		await write("b.py", 2);
		const complete = vi.fn(
			async () => '{"summary":"Returns a number.","citations":[1]}',
		);
		const options = {
			directory,
			api: { complete, models: async () => ["local"] },
			url: "http://localhost:8001/v1",
			model: "local",
			signal: new AbortController().signal,
		};
		const run = async () =>
			generate(
				root,
				await indexRepository(root, [], { workers: 1 }),
				{ path: "", mode: "hierarchy" },
				options,
			);
		expect(await run()).toMatchObject({ hits: 0, total: 5 });
		expect(await run()).toMatchObject({ hits: 5, total: 5 });
		const read = async () =>
			savedOverview(
				root,
				await indexRepository(root, [], { workers: 1 }),
				directory,
			);
		expect(await read()).toMatchObject({
			model: "local",
			summary: "Returns a number.",
		});
		await write("b.py", 3);
		expect(await read()).toBeNull();
		expect(await run()).toMatchObject({ hits: 2, total: 5 });
		options.model = "other";
		expect((await run()).hits).toBe(0);
		expect(complete).toHaveBeenCalledTimes(13);
		options.signal = AbortSignal.abort();
		await expect(run()).rejects.toThrow();
		expect(complete).toHaveBeenCalledTimes(13);
	} finally {
		for (const dir of [root, directory])
			await rm(dir, { recursive: true, force: true });
	}
});
