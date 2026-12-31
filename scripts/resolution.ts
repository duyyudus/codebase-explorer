import { resolve } from "node:path";
import { localCache } from "../src/server/cache/sqlite";
import { indexRepository } from "../src/server/indexer";
import { references } from "../src/server/references";
import { definitions } from "../src/symbols";

const root = resolve(process.argv[2]);
const repo = await indexRepository(root, [], { openCache: localCache() });
const path = "src/llama.cpp",
	name = "llama_model_load_from_file";
global.gc?.();
const rss = () => Math.round(process.memoryUsage.rss() / 1048576);
let peak = rss();
console.log("before MiB", peak);
const timer = setInterval(() => (peak = Math.max(peak, rss())), 10);
try {
	console.log(definitions(repo, "examples/simple/simple.cpp").get(name));
	for (let i = 0; i < 3; i++) {
		const start = performance.now();
		const result = await references(root, repo, path, name, 8, () => false);
		console.log(
			"lookup",
			Math.round(performance.now() - start),
			result.hits.length,
			result.skipped,
		);
		if (!i)
			console.log(result.hits.map((h) => `${h.path}:${h.line}`).join(" "));
	}
} finally {
	clearInterval(timer);
}
global.gc?.();
console.log({ peak, after: rss() });
