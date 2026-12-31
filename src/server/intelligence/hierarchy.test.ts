import { expect, test } from "vitest";
import { indexRepository } from "../indexer";
import { prompt } from "./explain";
import { plan, summarize } from "./hierarchy";

test("bounded bottom-up generation keeps citations and restricts a folder to its own code", async () => {
	const root = "tests/fixtures/storefront";
	const repo = await indexRepository(root, [], { workers: 1 });
	const node = plan(repo, { path: "checkout", mode: "hierarchy" });
	let calls = 0;
	const summary = await summarize(root, repo, node, async (data) => {
		calls++;
		expect(data.evidence.every((e) => e.path.startsWith("checkout/"))).toBe(
			true,
		);
		expect(Buffer.byteLength(prompt(data))).toBeLessThanOrEqual(12000);
		return {
			summary: "Unit",
			citations: data.evidence.slice(0, 1),
			sampled: true,
		};
	});
	expect(summary.children?.length).toBeGreaterThan(0);
	expect(calls).toBeLessThanOrEqual(7);
	expect(calls).toBeGreaterThan(1);
});
