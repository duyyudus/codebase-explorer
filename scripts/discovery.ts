import assert from "node:assert/strict";
import { localCache } from "../src/server/cache/sqlite";
import { workflowContext } from "../src/server/discovery/context";
import { curate } from "../src/server/discovery/curate";
import { buildGuide } from "../src/server/guide";
import { indexRepository } from "../src/server/indexer";
import { client, endpoint } from "../src/server/intelligence/client";
import { generate } from "../src/server/intelligence/generate";
import { checkDiscovery } from "./discovery-checks";
import { quality } from "./workflow-quality";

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
const project = process.argv
	.find((arg) => arg.startsWith("--check="))
	?.split("=")[1];
if (project) checkDiscovery(guide, project);
const order = guide.recommendations?.map((r) => r.index) ?? [];

const report = (ids: number[]) =>
	project
		? quality(guide, project, ids)
		: ids.map((i) => guide.workflows?.[i].entry);
console.log("Static", report(order));
if (process.argv.includes("--curate")) {
	const config = endpoint(),
		api = client(config),
		signal = new AbortController().signal,
		model = (await api.models(signal))[0];
	const ask = (fresh: boolean) =>
		curate(root, guide, api, config.url, model, signal, { refresh: fresh });
	const start = performance.now(),
		result = await ask(true),
		end = performance.now(),
		cached = await ask(false);
	console.log(
		"Curated",
		model,
		result.count,
		Math.round(end - start),
		Math.round(performance.now() - end),
		report(result.picks.map((p) => p.index)),
		result.picks.map((p) => [p.index, p.title]),
	);
	assert(cached.cached);
	assert.deepEqual(cached.picks, result.picks);
}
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
	const selected = list[i];
	if (!selected) throw Error("No workflow to explain.");
	const { path, line } = selected.entry;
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
