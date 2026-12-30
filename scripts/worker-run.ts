import type { ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { subscribe } from "node:diagnostics_channel";
import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { indexRepository } from "../src/server/indexer";

const [, , root, count] = process.argv;
const workers = Number(count);
const passes: unknown[] = [];
subscribe("child_process", (message) => {
	const child = (message as { process: ChildProcess }).process;
	if (process.env.EXPLORER_TRACE_DIR)
		child.on("message", (message) => {
			const batch = (message as { passes?: unknown[] }).passes;
			if (batch) passes.push(...batch);
		});
	child.once("spawn", () => console.log("pid", child.pid));
});
const usage = process.cpuUsage();
const start = performance.now();
const tasks: unknown[] = [];
const repo = await indexRepository(root, [], {
	workers,
	parallelRecovery: !process.argv.includes("--serial-recovery"),
	onPass: process.env.EXPLORER_TRACE_DIR ? (e) => passes.push(e) : undefined,
	onTask: process.env.EXPLORER_TRACE_DIR ? (e) => tasks.push(e) : undefined,
});
const seconds = (performance.now() - start) / 1000;
const { user, system } = process.cpuUsage(usage);
console.log("end");
if (process.env.EXPLORER_TRACE_DIR)
	writeFileSync(
		`${process.env.EXPLORER_TRACE_DIR}/${workers}.json`,
		JSON.stringify({
			start,
			seconds,
			tasks,
			passes,
			timeOrigin: performance.timeOrigin,
		}),
	);
console.log(
	JSON.stringify({
		workers,
		seconds,
		parentCpu: (user + system) / 1e6,
		threads: availableParallelism(),
		files: repo.files.length,
		sites: repo.sites.length,
		hash: createHash("sha256").update(JSON.stringify(repo)).digest("hex"),
	}),
);
