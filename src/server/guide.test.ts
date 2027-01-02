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
test("skip reStructuredText titles, directives and fields", () => {
	const text = `=========
Gardening
=========

.. image:: https://example.test/long-badge.svg
   :target: https://example.test/project

Introduction to gardens
-----------------------

Plan gardens with \`Trees <https://example.test>\`_ and paths.`;
	expect(description(text, "README.rst")).toEqual({
		path: "README.rst",
		line: 11,
		text: "Plan gardens with Trees and paths.",
	});
});
test("suggest indexed reading locations for a project without a native entry", async () => {
	const root = "tests/fixtures/storefront";
	const repo = await indexRepository(root, [], { workers: 1 });
	const guide = await buildGuide(root, repo);
	const link = guide.links.find(
		(l) => l.from === "api/routes" && l.to === "checkout/services",
	);
	expect(link?.imports).toBeGreaterThan(0);
	expect(
		link?.examples.some(
			(e) =>
				e.source.path === "api/routes/orders.py" &&
				e.destination.label === "submit" &&
				e.source.line === 8,
		),
	).toBe(true);
	expect(
		guide.components
			.find((c) => c.name === "checkout/services")
			?.api.some((a) => a.label === "submit"),
	).toBe(true);
	expect(guide.links.every((l) => l.from !== l.to)).toBe(true);
	expect(guide.reading.length).toBeGreaterThan(0);
	for (const item of guide.reading)
		expect(
			repo.analysis[item.path].definitions.some((d) => d.line === item.line),
		).toBe(true);
});
