import { createHash } from "node:crypto";
import { indexRepository } from "../src/server/indexer";

const [, , root, expected] = process.argv;
if (!root)
	throw Error("Expected repository path and optional baseline SHA-256");
async function measure(previous?: Awaited<ReturnType<typeof indexRepository>>) {
	const start = performance.now();
	const snapshot = await indexRepository(root, [], { previous });
	const ms = Math.round(performance.now() - start);
	const digest = createHash("sha256")
		.update(JSON.stringify(snapshot))
		.digest("hex");
	console.log(previous ? "Refresh" : "Full", ms, digest);
	if (expected && digest !== expected)
		throw Error("Snapshot changed from baseline");
	return { snapshot, digest };
}
const full = await measure();
const refresh = await measure(full.snapshot);
if (full.digest !== refresh.digest) throw Error("Refresh changed snapshot");
