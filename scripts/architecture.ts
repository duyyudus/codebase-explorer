import assert from "node:assert/strict";
import {
	explanation,
	impact,
	indexLinks,
	trace,
} from "../src/graph/architecture";
import { cycles } from "../src/graph/cycles";
import { localCache } from "../src/server/cache/sqlite";
import { indexRepository } from "../src/server/indexer";

const repo = await indexRepository(process.argv[2], [], {
	openCache: localCache(),
});
const { sites } = repo;
function measure<T>(label: string, fn: () => T) {
	const times = [];
	let result = fn();
	for (let i = 0; i < 21; i++) {
		const start = performance.now();
		result = fn();
		times.push(performance.now() - start);
	}
	console.log(label, "median ms", times.sort((a, b) => a - b)[10].toFixed(3));
	return result;
}
const start = "examples/simple/simple.cpp",
	middle = "include/llama.h",
	end = "ggml/include/ggml.h";
const forward = measure("Forward index", () => indexLinks(sites));
const steps = measure("Trace files", () => trace(forward, start, end));
console.log(
	repo.files.length,
	sites.length,
	steps.map((s) => [s.from, s.line, s.to]),
);
assert.deepEqual(
	steps.map((s) => s.to),
	[middle, end],
);
assert.equal(trace(forward, end, start).length, 0);
assert.equal(trace(forward, "examples/simple", "ggml").length, 2);

const reverse = measure("Reverse index", () => indexLinks(sites, true));
const affected = measure("Impact", () => impact(reverse, end));
assert.deepEqual(explanation(affected, start), steps);
const direct = [...affected.values()].filter((d) => d.distance === 1).length;
console.log("Impact", affected.size, "direct", direct);
for (const [file, d] of affected) {
	assert.equal(d.distance, explanation(affected, file).length);
	assert.equal(explanation(affected, file).at(-1)?.to, end);
}

for (const packages of [false, true]) {
	const graph = measure(packages ? "Package cycles" : "File cycles", () =>
		cycles(sites, packages),
	);
	const members = graph.groups.flat();
	console.log(
		"Cyclic groups",
		graph.groups.length,
		"members",
		members.length,
		"example",
		packages ? members : members.slice(0, 3),
	);
	for (const member of members) {
		const loop = graph.loop(member);
		assert.equal(loop[0]?.from, member);
		assert.equal(loop.at(-1)?.to, member);
		for (const [i, step] of loop.entries()) {
			if (i) assert.equal(loop[i - 1].to, step.from);
			assert.ok(sites.includes(step.original ?? step));
		}
	}
}
