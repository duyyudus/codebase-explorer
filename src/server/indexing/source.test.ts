import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { indexRepository, sourceAt } from "../indexer";

test("source is limited to analyzed, unchanged snapshot files", async () => {
	const root = await mkdtemp(join(tmpdir(), "explorer-source-"));
	try {
		const path = "main.ts";
		await writeFile(join(root, path), "export const answer = 42");
		await writeFile(join(root, ".env"), "private");
		const repo = await indexRepository(root);
		const hash = repo.analysis[path].sourceHash;
		expect(await sourceAt(root, repo, path, hash)).toEqual({
			status: 200,
			source: "export const answer = 42",
		});
		for (const other of [".env", "../main.ts", "toString"])
			expect(await sourceAt(root, repo, other, hash)).toEqual({ status: 404 });
		expect(await sourceAt(root, repo, path, "stale")).toEqual({ status: 409 });
		await writeFile(join(root, path), "changed");
		expect(await sourceAt(root, repo, path, hash)).toEqual({ status: 409 });
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
