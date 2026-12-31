import { expect, test } from "vitest";
import { buildGuide, description } from "./guide";
import { indexRepository } from "./indexer";

test("extract a local purpose with original line and skip README badges", () => {
	expect(
		description(
			"# Module\n![badge](img)\n## Description\n\nThe `driver` reads [orders](orders.md).",
		),
	).toEqual({ path: "README.md", line: 5, text: "The driver reads orders." });
	expect(description("")).toBeUndefined();
});
test("suggest indexed reading locations for a project without a native entry", async () => {
	const root = "tests/fixtures/storefront";
	const repo = await indexRepository(root, [], { workers: 1 });
	const guide = await buildGuide(root, repo);
	expect(guide.reading.length).toBeGreaterThan(0);
	for (const item of guide.reading)
		expect(
			repo.analysis[item.path].definitions.some((d) => d.line === item.line),
		).toBe(true);
});
