import { createHash } from "node:crypto";
import { localCache } from "../src/server/cache/sqlite";
import { indexRepository } from "../src/server/indexer";

const [, , root, expected] = process.argv;
if (!root)
	throw Error("Expected repository path and optional baseline SHA-256");
async function measure(previous?: Awaited<ReturnType<typeof indexRepository>>) {
	let hits = 0,
		parsed = 0;
	const start = performance.now();
	const snapshot = await indexRepository(root, [], {
		previous,
		openCache: process.argv.includes("--persistent") ? localCache() : undefined,
		onTask: ({ reused }) => {
			if (reused) hits++;
			else parsed++;
		},
	});
	const ms = Math.round(performance.now() - start);
	const digest = createHash("sha256")
		.update(JSON.stringify(snapshot))
		.digest("hex");
	console.log(previous ? "Refresh" : "Full", ms, digest, { hits, parsed });
	if (expected && expected !== "--persistent" && digest !== expected)
		throw Error("Snapshot changed from baseline");
	return { snapshot, digest };
}
const full = await measure();
const refresh = await measure(full.snapshot);
if (full.digest !== refresh.digest) throw Error("Refresh changed snapshot");
