// Hand-checked source locations for yllama.cpp 5a76ebf81.
import { createHash } from "node:crypto";
import { localCache } from "../src/server/cache/sqlite";
import { indexRepository } from "../src/server/indexer";
import { semantics } from "../src/server/semantics";

const simple = "examples/simple/simple.cpp",
	server = "tools/server/server-context.cpp",
	context = "src/llama-context.cpp",
	backend = "ggml/src/ggml-backend.cpp";
const cases: [string, number, string, string, number][] = [
	[simple, 98, "llama_model_load_from_file", "src/llama.cpp", 460],
	[simple, 105, "llama_model_get_vocab", "src/llama-model.cpp", 3809],
	[simple, 113, "llama_tokenize", "src/llama-vocab.cpp", 4834],
	[simple, 128, "llama_init_from_model", context, 4588],
	[simple, 141, "llama_sampler_init_greedy", "src/llama-sampler.cpp", 1122],
	[simple, 158, "llama_batch_ext_init", "src/llama-batch.cpp", 1532],
	[simple, 186, "llama_process", context, 5301],
	[simple, 195, "llama_sampler_sample", "src/llama-sampler.cpp", 904],
	[simple, 198, "llama_vocab_is_eog", "src/llama-vocab.cpp", 4750],
	[simple, 203, "llama_token_to_piece", "src/llama-vocab.cpp", 4845],
	[simple, 213, "batch_set_tokens", simple, 9],
	[server, 4669, "llama_process", context, 5301],
	[server, 4852, "common_sampler_sample", "common/sampling.cpp", 616],
	[context, 5304, "decode", context, 2220],
	[context, 2473, "process_ubatch", context, 1889],
	[context, 1917, "build_graph", "src/llama-model.cpp", 3753],
	[context, 1946, "graph_compute", context, 3236],
	[context, 3260, "ggml_backend_sched_graph_compute_async", backend, 2554],
	[backend, 2328, "ggml_backend_graph_compute_async", backend, 816],
	[backend, 2549, "ggml_backend_sched_graph_compute_async", backend, 2554],
];
const root = process.argv[2];
if (!root) throw Error("Expected yllama.cpp at 5a76ebf81");
const start = performance.now();
const repo = await indexRepository(root, [], { openCache: localCache() });
const indexMs = Math.round(performance.now() - start);
const { stats, ...g } = await semantics(root, repo);
const peakMiB = Math.round(process.resourceUsage().maxRSS / 1024);
const byPath = new Map(g.units.map((u) => [u.path, u]));
let correct = 0,
	wrong = 0;
for (const [path, line, name, to, at] of cases) {
	const calls = byPath.get(path)?.calls;
	const edge = g.edges.find(
		(e) =>
			e.path === path &&
			calls?.[e.call]?.line === line &&
			calls[e.call].name === name,
	);
	const t = edge?.target;
	const dest = t && byPath.get(t.path)?.symbols[t.index];
	if (t?.path === to && dest?.line === at && dest.name === name) correct++;
	else {
		if (t) wrong++;
		console.log({
			name,
			line,
			status: edge?.confidence,
			to: t?.path,
			at: dest?.line,
		});
	}
}
const external: [number, string][] = [
	[187, "fprintf"],
	[209, "printf"],
	[209, "c_str"],
	[210, "fflush"],
];
for (const [line, name] of external) {
	const edge = g.edges.find(
		(e) =>
			e.path === simple &&
			byPath.get(simple)?.calls[e.call].line === line &&
			byPath.get(simple)?.calls[e.call].name === name,
	);
	if (!edge || edge.target) throw Error(`External call regression ${name}`);
}
const hash = createHash("sha256");
for (const group of Object.values(g))
	for (const x of Array.isArray(group) ? group : [group])
		hash.update(JSON.stringify(x));
const digest = hash.digest("hex");
console.log({
	indexMs,
	...stats,
	peakMiB,
	digest,
	correct,
	wrong,
	expected: cases.length,
	external: external.length,
	counts: Object.fromEntries(
		Object.entries(g).map(([key, v]) => [
			key,
			Array.isArray(v) ? v.length : g.build.targets.length,
		]),
	),
	linked: g.edges.filter((e) => e.target).length,
});
if (
	!byPath.get(simple)?.entries.includes(25) ||
	!g.build.targets.some(
		(t) => t.name === "llama-simple" && t.entry === simple,
	) ||
	!g.build.targets.some((t) => t.name === "llama" && t.kind === "library") ||
	wrong ||
	correct !== cases.length ||
	g.skipped.length ||
	(process.argv[3] && digest !== process.argv[3])
)
	throw Error("Semantic regression or incompatible fork revision");
