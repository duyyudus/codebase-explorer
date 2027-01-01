import assert from "node:assert/strict";
import { localCache } from "../src/server/cache/sqlite";
import { stepContext } from "../src/server/flow/context";
import { flows } from "../src/server/flow/service";
import { indexRepository } from "../src/server/indexer";
import { client, endpoint } from "../src/server/intelligence/client";
import { generate } from "../src/server/intelligence/generate";

const root = process.argv[2];
if (!root) throw Error("Supply the yllama.cpp folder");
const repo = await indexRepository(root, [], { openCache: localCache() });
const load = flows(root, () => repo);
const simple = "examples/simple/simple.cpp",
	context = "src/llama-context.cpp",
	server = "tools/server/server-context.cpp";
const run = async (path: string, line: number) => {
	const a = repo.analysis[path],
		symbol = a.definitions.findIndex(
			(d) => d.line === line && ["function", "method"].includes(d.kind),
		);
	const start = performance.now();
	const data = await load({ path, symbol }, a.sourceHash ?? "");
	console.log(
		path,
		data.owner,
		data.steps.length,
		Math.round(performance.now() - start),
		"ms",
		Math.round(process.resourceUsage().maxRSS / 1024),
		"MiB",
	);
	return data;
};
const main = await run(simple, 25);
const dispatch = await run(context, 5301);
const batch = await run(server, 4634);
for (const [data, line, name, file, target] of [
	[main, 186, "llama_process", context, 5301],
	[main, 195, "llama_sampler_sample", "src/llama-sampler.cpp", 904],
	[main, 198, "llama_vocab_is_eog", "src/llama-vocab.cpp", 4750],
	[main, 213, "batch_set_tokens", simple, 9],
	[dispatch, 5304, "decode", context, 2220],
	[batch, 4669, "llama_process", context, 5301],
] as const) {
	const step = data.steps.find((s) => s.line === line && s.name.endsWith(name));
	console.log(
		line,
		step?.name,
		step?.link?.confidence,
		step?.link?.target?.symbol,
		step?.guards.map((g) => g.line),
	);
	assert.equal(step?.link?.target?.path, file);
	assert.equal(step?.link?.target?.line, target);
	assert.equal(step?.link?.confidence, line === 213 ? "Resolved" : "Probable");
	assert.notEqual(step?.link?.target?.symbol, undefined);
}
assert(
	batch.steps
		.find((s) => s.line === 4669 && s.name === "llama_process")
		?.guards.some((g) => g.text.startsWith("Callback")),
);
assert.equal(
	main.steps.find((s) => s.line === 195 && s.kind === "Call")?.output,
	"new_token_id",
);
assert(
	main.steps.some(
		(s) =>
			s.line === 188 &&
			s.kind === "Exit" &&
			s.guards.some((g) => g.line === 186),
	),
);
assert(
	main.steps.some(
		(s) =>
			s.line === 199 &&
			s.kind === "Exit" &&
			s.guards.some((g) => g.line === 184),
	),
);
assert.deepEqual(await run(simple, 25), main);
if (process.argv.includes("--share")) {
	const config = endpoint(),
		api = client(config),
		signal = new AbortController().signal,
		model = (await api.models(signal))[0];
	console.log(model);
	for (const [flow, line, name] of [
		[main, 186, "llama_process"],
		[dispatch, 5304, "ctx->decode"],
		[batch, 4669, "llama_process"],
	] as const) {
		const index = flow.steps.findIndex(
			(s) => s.line === line && s.name === name,
		);
		const step = () => stepContext(root, repo, flow, index);
		const start = performance.now();
		const ask = (refresh: boolean) =>
			generate(
				root,
				repo,
				{ ...flow.origin, mode: "direct" },
				{ model, api, url: config.url, signal, refresh, step },
			);
		const result = await ask(true);
		const done = performance.now();
		const repeat = await ask(false);
		console.log({
			line,
			fresh: Math.round(done - start),
			cached: Math.round(performance.now() - done),
			summary: result.summary,
			citations: result.citations.map((c) => `${c.path}:${c.line}`),
		});
		assert.equal(repeat.hits, 1);
		assert.equal(repeat.summary, result.summary);
		assert(
			result.citations.some(
				(c) => c.path === flow.origin.path && c.line === line,
			),
		);
	}
}
