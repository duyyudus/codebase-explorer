import assert from "node:assert/strict";
import { resolve } from "node:path";
import { localCache } from "../src/server/cache/sqlite";
import { indexRepository } from "../src/server/indexer";
import { digest } from "../src/server/indexing/source";
import { navigationCache } from "../src/server/navigation/cache";
import { query, reader } from "../src/server/navigation/query";
import { references } from "../src/server/references";
import { definitions } from "../src/symbols";

// Manually checked against yllama.cpp 5a76ebf81, excluding the header and implementation.
const calls = [
	"common/common.cpp:1734",
	"examples/batched/batched.cpp:48",
	"examples/diffusion/diffusion-cli.cpp:123",
	"examples/idle/idle.cpp:37",
	"examples/llama.android/lib/src/main/cpp/ai_chat.cpp:67",
	"examples/passkey/passkey.cpp:70",
	"examples/simple/simple.cpp:98",
	"examples/simple-chat/simple-chat.cpp:85",
	"tests/llama-context/cases-kv.cpp:763",
	"tests/test-autorelease.cpp:14",
	"tests/test-backend-sampler.cpp:65",
	"tests/test-fp8.cpp:175",
	"tests/test-fusion.cpp:123",
	"tests/test-grammar-llguidance.cpp:1170",
	"tests/test-model-load-cancel.cpp:24",
	"tests/test-quantize-stats.cpp:317",
	"tests/test-rset-release.cpp:32",
	"tests/test-thread-safety.cpp:73",
	"tests/test-tokenizer-0.cpp:160",
	"tests/test-tokenizer-1-bpe.cpp:50",
	"tests/test-tokenizer-1-spm.cpp:39",
	"tests/test-tokenizer-1-spm.cpp:133",
	"tools/batched-bench/batched-bench.cpp:48",
	"tools/imatrix/imatrix.cpp:1987",
	"tools/llama-bench/llama-bench.cpp:2341",
	"tools/tokenize/tokenize.cpp:147",
];
const root = resolve(process.argv[2]);
const repo = await indexRepository(root, [], { openCache: localCache() });
const path = "src/llama.cpp",
	name = "llama_model_load_from_file";
const cache = navigationCache(
	root,
	true,
	process.argv[3] && process.argv[3] !== "--compare"
		? resolve(process.argv[3])
		: undefined,
);
const raw = cache.wrap(repo, reader(root, repo));
let elapsed = 0;
const read: typeof raw = async (...args) => {
	const t = performance.now();
	const facts = await raw(...args);
	elapsed += performance.now() - t;
	return facts;
};
const point = { line: 460, column: 22 };
const stop = () => false;
global.gc?.();
const rss = () => Math.round(process.memoryUsage.rss() / 1048576);
let peak = rss();
console.log("before MiB", peak);
const timer = setInterval(() => (peak = Math.max(peak, rss())), 10);
try {
	for (let i = 0; i < 3; i++) {
		const start = performance.now();
		const result = await cache.lookup(
			repo,
			[path, name, point],
			() => references(root, repo, path, name, 8, stop, point, read),
			stop,
		);
		console.log(
			"lookup",
			(performance.now() - start).toFixed(2),
			result.hits.length,
			result.skipped,
		);
		assert.deepEqual(
			result.hits.map((h) => `${h.path}:${h.line}`).sort(),
			calls.slice().sort(),
		);
		if (!i) {
			console.log(
				"facts ms",
				Math.round(elapsed),
				"digest",
				digest(JSON.stringify(result)),
			);
			console.log(
				"confidence",
				result.hits.reduce<Record<string, number>>((counts, h) => {
					counts[h.confidence] = (counts[h.confidence] ?? 0) + 1;
					return counts;
				}, {}),
			);
		}
	}
} finally {
	clearInterval(timer);
}
global.gc?.();
console.log({ peak, after: rss() });

const example = "examples/simple/simple.cpp";
const from = await read(example);
const baseline = definitions(repo, example);
let unique = 0,
	correct = 0;
const cases: [number, string, string, number][] = [
	[95, "llama_model_default_params", "llama-model", 3785],
	[98, name, "llama", 460],
	[109, "llama_tokenize", "llama-vocab", 4834],
	[113, "llama_tokenize", "llama-vocab", 4834],
	[120, "llama_context_default_params", "llama-context", 4543],
	[128, "llama_init_from_model", "llama-context", 4588],
	[233, "llama_sampler_free", "llama-sampler", 421],
	[235, "llama_model_free", "llama-model", 3813],
];
for (const [line, symbol, file, expected] of cases) {
	const at = from?.items.find((o) => o.line === line && o.name === symbol);
	if (!at) throw Error(symbol);
	const { resolution: r } = await query(repo, example, symbol, at, read, stop);
	const right = (m: { path: string; line: number }) =>
		m.path === `src/${file}.cpp` && m.line === expected;
	const old = baseline.get(symbol) ?? [];
	if (old.length === 1 && right(old[0])) unique++;
	if (r.matches.length === 1 && right(r.matches[0])) correct++;
	console.log(
		line,
		symbol,
		old.length,
		r.confidence,
		r.matches.map((m) => `${m.path}:${m.line}`),
	);
}
console.log({ unique, correct });
cache.close();
assert.equal(correct, cases.length);
for (const [symbol, line, target] of [
	["model_params", 98, 95],
	["model", 100, 98],
	["n_prompt", 112, 109],
	["ctx", 130, 128],
] as const) {
	const o = from?.items.find((o) => o.name === symbol && o.line === line);
	assert.ok(o, symbol);
	const r = await query(repo, example, symbol, o, reader(root, repo), stop);
	assert.deepEqual(
		r.resolution.matches.map((m) => m.line),
		[target],
	);
	console.log(symbol, r.resolution.confidence, target);
}

// Optional parity run outside the timed region. Ignore focused reads for the control.
if (process.argv.includes("--compare")) {
	const full = reader(root, repo);
	for (const [file, symbol, line] of [
		[path, name, 460],
		[path, "llama_model_load_from_splits", 467],
		["src/llama-context.cpp", "llama_memory_clear", 5010],
		["src/llama-model.cpp", "llama_model_get_vocab", 3809],
		[example, "model_params", 95],
	] as const) {
		const location = (await full(file))?.items.find(
			(o) => o.line === line && o.name === symbol,
		);
		assert.ok(location, symbol);
		const control = await references(
			root,
			repo,
			file,
			symbol,
			8,
			stop,
			location,
			(p, text) => full(p, text),
		);
		const actual = await references(
			root,
			repo,
			file,
			symbol,
			8,
			stop,
			location,
			full,
		);
		assert.deepEqual(actual, control, symbol);
		console.log("parity", symbol, actual.hits.length);
	}
}
