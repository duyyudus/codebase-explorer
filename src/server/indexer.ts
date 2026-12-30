import { realpath, stat } from "node:fs/promises";
import { basename } from "node:path";
import type { Analyzer, ScanProgress, Snapshot } from "../index-model";
import { analyze } from "./indexing/analysis";
import type { IndexOptions } from "./indexing/context";
import { discover } from "./indexing/discovery";
import { resolveDependencies } from "./indexing/resolution";
import { readText } from "./indexing/source";

export { defaultWorkers } from "./indexing/scheduler";
export { sourceAt } from "./indexing/source";

const parserKeys = new WeakMap<Snapshot, string>();
export async function indexRepository(
	input: string,
	includeDirs: string[] = [],
	options: IndexOptions = {},
) {
	const root = await realpath(input);
	const parserKey = JSON.stringify([root, options.annotations ?? []]);
	const reuse =
		options.previous &&
		!options.clangAst &&
		parserKeys.get(options.previous) === parserKey
			? options.previous.analysis
			: undefined;
	const limit = options.maxMiB ?? 8;
	if (!(await stat(root)).isDirectory())
		throw Error("Expected a repository directory");
	const configs = new Map<string, string>();
	const repo: Snapshot = {
		name: basename(root),
		files: [],
		analysis: Object.create(null),
		issues: [],
		sites: [],
	};
	const queue: { path: string; analyzer: Analyzer }[] = [];
	const started = Date.now();
	let last = 0;
	function report(phase: ScanProgress["phase"], processed = 0, path?: string) {
		if (!options.onProgress) return;
		const now = Date.now();
		if (
			path &&
			(phase !== "analyze" ||
				(processed > 0 && processed < queue.length - 1)) &&
			now - last < 100
		)
			return;
		last = now;
		options.onProgress({
			name: repo.name,
			phase,
			found: repo.files.length,
			processed,
			total: queue.length,
			path,
			started,
		});
	}
	report("discover");
	const read = (path: string, max = limit) => readText(root, path, max);
	const context = { root, repo, queue, configs, options, read, report };
	await discover(context);
	report("analyze");
	await analyze(context, reuse);
	report("resolve", queue.length);
	await resolveDependencies(context, includeDirs);
	if (!options.clangAst) parserKeys.set(repo, parserKey);
	report("prepare", queue.length);
	return repo;
}
