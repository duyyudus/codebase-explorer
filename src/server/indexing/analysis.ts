import type { Analysis } from "../../index-model";
import type { AnalysisCache } from "../cache/types";
import { HeaderRecovery } from "../workers/header-recovery";
import { parserProcess } from "../workers/parallel";
import type { Context } from "./context";
import { defaultWorkers, dispatchOrder } from "./scheduler";
import { digest } from "./source";
export async function analyze(
	{ root, repo, queue, options, read, report }: Context,
	cache?: AnalysisCache,
) {
	const annotations = new Set(options.annotations);
	const workers = options.workers ?? defaultWorkers(queue.length);
	if (!Number.isInteger(workers) || workers < 1 || workers > 16)
		throw Error("Expected 1 to 16 workers");
	const order = await dispatchOrder(root, queue, cache?.warm ? 1 : workers);
	const results = new Array<Analysis | string>(queue.length);
	const recovery =
		workers > 1 && options.parallelRecovery !== false
			? new HeaderRecovery(annotations, options.onPass)
			: undefined;
	const active = new Set<string>();
	let next = 0,
		done = 0;
	async function run(_: unknown, lane: number) {
		let parser: ReturnType<typeof parserProcess> | undefined;
		let parallel = workers > 1;
		try {
			while (next < queue.length) {
				const helper =
					parser && !parser.stopped && parallel
						? recovery?.claim(parser)
						: undefined;
				if (helper) {
					await helper;
					continue;
				}
				const i = order[next++];
				const { path, analyzer } = queue[i];
				active.add(path);
				if (done || next === 1) report("analyze", done, path);
				try {
					const start = options.onTask ? performance.now() : 0;
					const source = await read(path);
					const hash = digest(source);
					const ready = options.onTask ? performance.now() : 0;
					let previous: Analysis | undefined;
					try {
						previous = await cache?.get(path, hash);
					} catch {
						// A failed cache lookup must not skip a readable file.
						previous = undefined;
					}
					if (previous) {
						results[i] = previous;
					} else {
						let data: Analysis;
						if (parallel) {
							try {
								parser ??= parserProcess(options.annotations ?? []);
								data = await (recovery?.analyze(parser, source, path) ??
									parser.analyze(source, path));
							} catch (err) {
								if (parser && !parser.stopped) throw err;
								parallel = false;
								data = analyzer.analyze(source, path);
							}
						} else data = analyzer.analyze(source, path);
						data.sourceHash = hash;
						results[i] = data;
					}
					options.onTask?.({
						reused: !!previous,
						lane,
						path,
						start,
						ready,
						finish: performance.now(),
						size: source.length,
					});
				} catch (err) {
					results[i] =
						err instanceof Error && !("code" in err)
							? err.message
							: "Unable to read entry";
				}
				done++;
				active.delete(path);
				// The last file can still need several seconds of parser recovery.
				if (next === queue.length && active.size === 1)
					report("analyze", done, [...active][0]);
			}
		} finally {
			parser?.close();
		}
	}
	await Promise.all(
		Array.from({ length: Math.min(queue.length, workers) }, run),
	);
	// Preserve discovery order for resolution, diagnostics and stable snapshots.
	for (const [i, data] of results.entries()) {
		const path = queue[i].path;
		if (typeof data === "string") {
			delete repo.analysis[path];
			repo.issues.push({ path, message: data });
			continue;
		}
		repo.analysis[path] = data;
		for (const message of data.errors) repo.issues.push({ path, message });
	}
}
