import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { budgets, type Depth } from "../../intelligence";
import { indexRepository } from "../indexer";
import { semantics } from "../semantics";
import { architecture } from "./architecture";
import { generate } from "./generate";
import { traceContext, traces } from "./paths";

const root = resolve("tests/fixtures/storefront");
test("rank only scoped files and order package priorities deterministically", async () => {
	const repo = await indexRepository(root, [], { workers: 1 });
	const graph = await semantics(root, repo);
	const files = Object.keys(repo.analysis);
	const groups = architecture(repo, graph, files, "", "");
	expect(groups.map((g) => g.weight)).toEqual(
		groups.map((g) => g.weight).sort((a, b) => b - a),
	);
	expect(architecture(repo, graph, [files[0]], "", "")[0].files).toEqual([
		files[0],
	]);
	expect(groups.length).toBeGreaterThan(1);
	const trace = traces(graph, new Set(files));
	const steps = files.map(trace).sort((a, b) => b.length - a.length)[0];
	expect(steps.length).toBeGreaterThan(1);
	expect(steps.length).toBeLessThanOrEqual(5);
	const data = await traceContext(root, repo, steps);
	expect(data.evidence[0].kind).toBe("resolved call");
	expect(data.evidence.at(-1)?.kind).toBe("definition");
	expect(traces(graph, new Set())(steps[0].path)).toEqual([]);
});
test("all depth presets bound requests, count evidence and stay inside the selection", async () => {
	const repo = await indexRepository(root, [], { workers: 1 });
	const directory = await mkdtemp(join(tmpdir(), "adaptive-summary-"));
	onTestFinished(() => rm(directory, { recursive: true, force: true }));
	for (const mode of Object.keys(budgets) as Depth[]) {
		const path = mode === "deep" ? "checkout" : "";
		const sampled = new Set<string>();
		const answer = await generate(
			root,
			repo,
			{ path, mode },
			{
				directory,
				refresh: true,
				url: "fixture",
				model: "test",
				signal: new AbortController().signal,
				api: {
					models: async () => [],
					complete: async (_m, _s, input) => {
						expect(Buffer.byteLength(input)).toBeLessThanOrEqual(12000);
						for (const e of JSON.parse(input).evidence) {
							if (path) expect(e.path.startsWith(`${path}/`)).toBe(true);
							sampled.add(e.path);
						}
						return JSON.stringify({
							summary: "Verified fixture",
							citations: [1],
						});
					},
				},
			},
		);
		expect(answer.total).toBeLessThanOrEqual(budgets[mode]);
		expect(answer.coverage?.files).toBe(sampled.size);
		expect(answer.coverage?.packages.length).toBeGreaterThan(1);
	}
});
