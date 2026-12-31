// Hand-checked source locations for yllama.cpp 5a76ebf81.
import { createHash } from "node:crypto";
import { localCache } from "../src/server/cache/sqlite";
import { indexRepository } from "../src/server/indexer";
import { semantics } from "../src/server/semantics";

const simple = "examples/simple/simple.cpp",
	server = "tools/server/server-context.cpp",
	context = "src/llama-context.cpp",
	backend = "ggml/src/ggml-backend.cpp";
const model = "src/models/llama.cpp",
	graph = "src/llama-graph.cpp",
	ggml = "ggml/src/ggml.c";
const cases: [string, number, string, string, number, string?][] = [
	[model, 37, "tn", "src/llama-arch.h", 1033, "operator()"],
	["src/models/dflash.cpp", 104, "tn", "src/llama-arch.h", 1037, "operator()"],
	[
		"tools/mtmd/mtmd-model.cpp",
		1586,
		"get_tensor",
		"tools/mtmd/mtmd-model.cpp",
		1557,
	],
	["common/arg.cpp", 1027, "print_options", "common/arg.cpp", 998],
	[
		"ggml/src/ggml-openvino/utils.cpp",
		277,
		"append",
		"ggml/src/ggml-openvino/utils.cpp",
		257,
	],
	[
		"tests/test-backend-sampler.cpp",
		1999,
		"make_batch",
		"tests/test-backend-sampler.cpp",
		1891,
	],
	[
		"common/chat-auto-parser-generator.cpp",
		136,
		"literal",
		"common/peg-parser.h",
		442,
	],
	[
		"ui/lib/voice/src/session.ts",
		113,
		"connect",
		"ui/lib/voice/src/realtime.ts",
		185,
	],
	[
		"ui/apps/chat/tests/unit/conversation-import.test.ts",
		72,
		"parseImportFile",
		"ui/apps/chat/src/lib/services/conversation-transfer.service.ts",
		170,
	],
	[
		"ui/apps/chat/demo/fixtures/traces.ts",
		269,
		"user",
		"ui/apps/chat/demo/fixtures/traces.ts",
		91,
	],
	["conversion/llama.py", 17, "register", "conversion/base.py", 1881],
	["conversion/llama.py", 32, "example", "conversion/base.py", 1892],
	["conversion/llama.py", 38, "__init__", "conversion/base.py", 1918],
	[
		"conversion/llama.py",
		166,
		"set_gguf_parameters",
		"conversion/base.py",
		2012,
	],
	["conversion/llama.py", 252, "format_tensor_name", "conversion/base.py", 898],
	["conversion/llama.py", 304, "modify_tensors", "conversion/base.py", 1173],
	[model, 10, "n_layer", "src/llama-hparams.cpp", 362],
	["tests/test-batch-alloc.cpp", 178, "assert_equal", "tests/testing.h", 241],
	[
		"ggml/src/ggml-opencl/ops/rms_norm.cpp",
		303,
		"enqueue_ndrange_kernel",
		"ggml/src/ggml-opencl/cl-common.h",
		1000,
	],
	[model, 37, "create_tensor", "src/llama-model.cpp", 4305],
	[model, 132, "build_norm", graph, 2026],
	[model, 135, "cb", graph, 1814],
	[model, 166, "ggml_add", ggml, 2121],
	[model, 224, "build_lora_mm", graph, 1908],
	["src/models/qwen2.cpp", 98, "ggml_get_rows", ggml, 4075],
	[
		"ggml/src/ggml-cuda/mmq-vec-dot.cuh",
		535,
		"ggml_cuda_mmq_get_sram_stride",
		"ggml/src/ggml-cuda/mmq.cuh",
		376,
	],
	[
		"ggml/src/ggml-hexagon/htp/flash-attn-ops.c",
		1072,
		"dma_queue_pop",
		"ggml/src/ggml-hexagon/htp/dma-queue.h",
		365,
	],
	["ggml/src/ggml-sycl/softmax.cpp", 414, "ggml_nrows", ggml, 1313],
	[
		"ggml/src/ggml-webgpu/ggml-webgpu.cpp",
		2324,
		"ggml_get_op_params_f32",
		"ggml/src/ggml-impl.h",
		191,
	],
	["tools/mtmd/models/lfm3vl.cpp", 100, "ggml_reshape_3d", ggml, 3868],
	["common/chat-peg-parser.cpp", 514, "literal", "common/peg-parser.h", 442],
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
for (const [path, line, name, to, at, expectedName = name] of cases) {
	const calls = byPath.get(path)?.calls;
	const edge = g.edges.find(
		(e) =>
			e.path === path &&
			calls?.[e.call]?.line === line &&
			calls[e.call].name === name,
	);
	const t = edge?.target;
	const dest = t && byPath.get(t.path)?.symbols[t.index];
	if (t?.path === to && dest?.line === at && dest.name === expectedName)
		correct++;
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
const classifications = [
	["ggml/src/ggml-cuda/mmq-config-ampere.cuh", 2, "CASE", "macro"],
	["ggml/src/ggml-cpu/arch/arm/quants.c", 148, "UNUSED", "macro"],
	["ggml/src/ggml-cpu/arch/x86/quants.c", 452, "_mm256_add_epi32", "external"],
	["ggml/src/ggml-hexagon/htp/argsort-ops.c", 976, "Q6_V_lo_W", "external"],
	["ggml/src/ggml-opencl/ops/abs.cpp", 18, "clCreateKernel", "external"],
	["conversion/__init__.py", 489, "len", "external"],
	[
		"ui/apps/chat/src/lib/services/parameter-sync.service.spec.ts",
		64,
		"expect",
		"external",
	],
	["src/models/qwen2.cpp", 56, "GGML_ASSERT", "macro"],
	["ggml/src/ggml-opencl/ops/rms_norm.cpp", 19, "CL_CHECK", "macro"],
	[simple, 209, "printf", "external"],
	[model, 5, "get_key", "internal"],
	["tools/server/tests/unit/test_completion.py", 27, "make_request", "unknown"],
] as const;
for (const [path, line, name, category] of classifications) {
	const calls = byPath.get(path)?.calls;
	const edge = g.edges.find(
		(e) =>
			e.path === path &&
			calls?.[e.call].line === line &&
			calls[e.call].name === name,
	);
	if (edge?.category !== category || edge.target)
		throw Error(`Unexpected classification for ${name}: ${edge?.category}`);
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
	classifications: classifications.length,
	callCoverage: g.callCoverage,
	counts: Object.fromEntries(
		Object.entries(g)
			.filter(([k]) => k !== "callCoverage")
			.map(([key, v]) => [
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
