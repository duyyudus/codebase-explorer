import { realpath, stat } from "node:fs/promises";
import { basename } from "node:path";
import type { Analyzer, ScanProgress, Snapshot } from "../index-model";
import { memoryCache } from "./cache/memory";
import { analyze } from "./indexing/analysis";
import type { IndexOptions } from "./indexing/context";
import { discover } from "./indexing/discovery";
import { remember, restore } from "./indexing/live";
import { resolveDependencies } from "./indexing/resolution";
import { readText } from "./indexing/source";

export { defaultWorkers } from "./indexing/scheduler";
export { sourceAt } from "./indexing/source";

// Bump when the meaning of stored parser output changes.
const analyzerVersion = 1;
export async function indexRepository(
	input: string,
	includeDirs: string[] = [],
	options: IndexOptions = {},
) {
	const root = await realpath(input);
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
	const checked = performance.now();
	const prior = await restore(context);
	if (!prior) await discover(context);
	const cleanDiscovery = repo.issues.length === 0;
	report("analyze");
	// Clang enrichment mutates definitions, so keep enriched snapshots isolated.
	const cache = options.clangAst
		? undefined
		: await (options.openCache ?? memoryCache)(
				{ root, annotations: options.annotations ?? [], analyzerVersion },
				options.previous,
			);
	try {
		await analyze(context, cache);
		if (prior) {
			// A read may race with a deletion or atomic save. Rediscover before publishing.
			if (queue.some(({ path }) => !Object.hasOwn(repo.analysis, path))) {
				return indexRepository(root, includeDirs, {
					...options,
					changedPaths: undefined,
				});
			}
			repo.issues = [];
			for (const [path, data] of Object.entries(repo.analysis)) {
				for (const message of data.errors) repo.issues.push({ path, message });
			}
		}
		if (
			cleanDiscovery &&
			queue.every(({ path }) => Object.hasOwn(repo.analysis, path))
		)
			remember(context, prior?.checked ?? checked);
		report("resolve", queue.length);
		await resolveDependencies(context, includeDirs);
		await cache?.publish(repo);
		report("prepare", queue.length);
		return repo;
	} finally {
		cache?.close?.();
	}
}
