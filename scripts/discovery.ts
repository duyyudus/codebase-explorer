import assert from "node:assert/strict";
import { localCache } from "../src/server/cache/sqlite";
import { workflowContext } from "../src/server/discovery/context";
import { buildGuide } from "../src/server/guide";
import { indexRepository } from "../src/server/indexer";
import { client, endpoint } from "../src/server/intelligence/client";
import { generate } from "../src/server/intelligence/generate";
import { checkDiscovery } from "./discovery-checks";

const root = process.argv[2];
const start = performance.now();
const repo = await indexRepository(root, [], { openCache: localCache() });
const t = performance.now();
const guide = await buildGuide(root, repo);
console.log({
	root,
	indexMs: Math.round(t - start),
	guideMs: Math.round(performance.now() - t),
	peakMB: Math.round(process.resourceUsage().maxRSS / 1024),
	bytes: JSON.stringify(guide).length,
	entries: guide.entries.length,
	reading: guide.reading,
	components: guide.components.length,
});
console.log(
	guide.workflows?.length,
	guide.boundaries?.length,
	guide.workflows?.slice(0, 6).map((w) => w.title),
	guide.workflows
		?.find(
			(w) => w.title === "Send message" || w.entry.path.endsWith("simple.cpp"),
		)
		?.steps.map((s) => s.label),
);
const check = process.argv.find((arg) => arg.startsWith("--check="));
if (check) checkDiscovery(guide, check.split("=")[1]);
if (process.argv.includes("--share")) {
	const config = endpoint(),
		api = client(config),
		signal = new AbortController().signal,
		model = (await api.models(signal))[0];
	const list = guide.workflows ?? [];
	const i = list.findIndex(
		(w) =>
			w.title === "Send message" ||
			w.entry.path === "examples/simple/simple.cpp",
	);
	const { path, line } = list[i].entry;
	const selection = {
		path,
		symbol: repo.analysis[path].definitions.findIndex((d) => d.line === line),
		mode: "direct" as const,
	};
	const ask = (refresh: boolean) =>
		generate(root, repo, selection, {
			model,
			api,
			url: config.url,
			signal,
			refresh,
			step: () => workflowContext(root, repo, guide, selection, i),
		});
	const begin = performance.now(),
		result = await ask(true),
		end = performance.now(),
		repeat = await ask(false);
	console.log(
		model,
		result.summary,
		result.citations.map((c) => c.path + ":" + c.line),
		Math.round(end - begin),
		Math.round(performance.now() - end),
	);
	assert.equal(repeat.hits, 1);
	assert.equal(repeat.summary, result.summary);
}
