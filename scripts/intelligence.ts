import type { Selection } from "../src/intelligence";
import { localCache } from "../src/server/cache/sqlite";
import { indexRepository } from "../src/server/indexer";
import { adaptive, adaptiveMode } from "../src/server/intelligence/adaptive";
import { client, endpoint } from "../src/server/intelligence/client";
import { prompt } from "../src/server/intelligence/explain";
import { generate } from "../src/server/intelligence/generate";
import { plan, summarize } from "../src/server/intelligence/hierarchy";

const root = process.argv[2];
if (!root)
	throw Error(
		"Expected a repository path. Add --share to send the listed selection.",
	);
const config = endpoint();
const repo = await indexRepository(root, [], { openCache: localCache() });
const selection: Selection = {
	path: process.argv[3]?.startsWith("--") ? "" : (process.argv[3] ?? ""),
	mode: (process.argv.find((a) => a.startsWith("--depth="))?.split("=")[1] ??
		"hierarchy") as Selection["mode"],
};
const planning = performance.now();
const detailed = adaptiveMode(selection.mode)
	? await adaptive(root, repo, selection)
	: undefined;
const tree = detailed?.tree ?? plan(repo, selection);
console.log(
	config.url,
	JSON.stringify(tree, (key, value) =>
		key === "loop"
			? value?.map((e: { line: number }) => e.line)
			: key === "files"
				? value.slice(0, 3)
				: value,
	),
);
if (process.argv.includes("--validate")) {
	const files = new Set<string>();
	let requests = 0,
		maxBytes = 0;
	await summarize(root, repo, tree, async (data) => {
		requests++;
		for (const e of data.evidence) files.add(e.path);
		maxBytes = Math.max(maxBytes, Buffer.byteLength(prompt(data)));
		if (maxBytes > 12000 || !data.evidence.length)
			throw Error(`Bad context: ${data.subject}`);
		return {
			summary: "x".repeat(400),
			citations: data.evidence.slice(0, 4),
			sampled: true,
		};
	});
	console.log({
		localOnly: true,
		requests,
		...detailed?.coverage,
		packages: detailed?.coverage.packages.length,
		files: files.size,
		maxBytes,
		ms: Math.round(performance.now() - planning),
	});
} else if (process.argv.includes("--share")) {
	const api = client(config),
		signal = new AbortController().signal;
	const model = (await api.models(signal))[0];
	console.log(model);
	let first = "";
	for (let i = 0; i < (process.env.EXPLORER_CACHE === "off" ? 1 : 2); i++) {
		const start = performance.now();
		const { hits, total, ...answer } = await generate(root, repo, selection, {
			api,
			url: config.url,
			model,
			signal,
			refresh: i === 0 && !process.argv.includes("--resume"),
			progress: console.log,
		});
		console.log({
			ms: Math.round(performance.now() - start),
			peakMiB: Math.round(process.resourceUsage().maxRSS / 1024),
			hits,
			total,
			coverage: answer.coverage,
			summary: answer.summary,
			citations: answer.citations.map((c) => [c.path, c.line]),
		});
		if (i === 0) first = JSON.stringify(answer);
		else if (first !== JSON.stringify(answer) || hits !== total)
			throw Error("Summary cache mismatch");
	}
}
