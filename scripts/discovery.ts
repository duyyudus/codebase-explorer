import { localCache } from "../src/server/cache/sqlite";
import { buildGuide } from "../src/server/guide";
import { indexRepository } from "../src/server/indexer";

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
