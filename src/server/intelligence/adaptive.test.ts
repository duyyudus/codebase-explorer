import { resolve } from "node:path";
import { expect, test } from "vitest";
import { indexRepository } from "../indexer";
import { semantics } from "../semantics";
import { architecture } from "./architecture";

const root = resolve("tests/fixtures/storefront");
test("rank only scoped files and diversify packages before repeating siblings", async () => {
	const repo = await indexRepository(root, [], { workers: 1 });
	const graph = await semantics(root, repo);
	const files = Object.keys(repo.analysis);
	const groups = architecture(repo, graph, files, "", "");
	const packages = groups.map((g) => g.name.split("/")[0]);
	expect(new Set(packages.slice(0, new Set(packages).size))).toEqual(
		new Set(packages),
	);
	expect(architecture(repo, graph, [files[0]], "", "")[0].files).toEqual([
		files[0],
	]);
	expect(groups.length).toBeGreaterThan(1);
});
