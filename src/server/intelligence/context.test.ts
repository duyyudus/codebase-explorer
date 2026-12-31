import { expect, test } from "vitest";
import { indexRepository } from "../indexer";
import { context, filesFor } from "./context";

const root = "tests/fixtures/storefront";
test("context respects serialized byte limits and snapshot boundaries", async () => {
	const repo = await indexRepository(root, [], { workers: 1 });
	const path = filesFor(repo, { path: "checkout" })[0];
	const data = await context(root, repo, { path }, 1000);
	expect(Buffer.byteLength(JSON.stringify(data))).toBeLessThanOrEqual(1000);
	expect(data.evidence.some((e) => e.kind === "import")).toBe(true);
	expect(() => filesFor(repo, { path: "../" })).toThrow();
	expect(() => filesFor(repo, { path, symbol: 999 })).toThrow();
	repo.analysis[path].sourceHash = "stale";
	await expect(context(root, repo, { path })).rejects.toThrow("Source changed");
});
