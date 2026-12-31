import { localCache } from "../src/server/cache/sqlite";
import { indexRepository } from "../src/server/indexer";
import { semantics } from "../src/server/semantics";

const root = process.argv[2];
if (!root) throw Error("Expected repository path");
const start = performance.now();
const repo = await indexRepository(root, [], { openCache: localCache() });
const indexMs = Math.round(performance.now() - start);
const graph = await semantics(root, repo);
const { units, edges, api, crossings, components, stats, skipped, build } =
	graph;
if (process.argv.includes("--json")) console.log(JSON.stringify(graph));
else
	console.log({
		indexMs,
		...stats,
		files: units.length,
		skipped: skipped.length,
		targets: build.targets.length,
		entries: units.filter((u) => u.entries.length).length,
		symbols: units.reduce((s, u) => s + u.symbols.length, 0),
		calls: edges.length,
		callCoverage: graph.callCoverage,
		linked: edges.filter((e) => e.target).length,
		interfaces: api.length,
		crossings: crossings.length,
		components: components.length,
		peakMiB: Math.round(process.resourceUsage().maxRSS / 1024),
	});
