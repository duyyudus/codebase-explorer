import { lstat } from "node:fs/promises";
import { join } from "node:path";
import type { Snapshot } from "../../index-model";
import { nativeAnalyzer } from "../analyzers/native";
import { analyzerFor } from "../analyzers/registry";
import { largeSourceBytes } from "../workers/header-recovery";
import type { Context } from "./context";

// Only in-process, successful scans have a reusable discovery result.
// A serialized snapshot alone cannot establish a continuous watch history.
type Inventory = {
	scope: string;
	configs: Map<string, string>;
	checked: number;
};
const inventories = new WeakMap<Snapshot, Inventory>();
function scope({ root, options }: Context) {
	return JSON.stringify([
		root,
		options.maxMiB,
		options.annotations ?? [],
		options.database,
	]);
}
export function remember(ctx: Context, checked: number) {
	if (!ctx.options.clangAst)
		inventories.set(ctx.repo, {
			scope: scope(ctx),
			configs: ctx.configs,
			checked,
		});
}

export async function restore(ctx: Context) {
	const { options, root, repo, queue, configs } = ctx;
	const { previous, changedPaths } = options;
	if (!previous || !changedPaths?.size || options.clangAst) return;
	const prior = inventories.get(previous);
	// Bound the lifetime of hints in case an OS notification was lost.
	if (
		!prior ||
		prior.scope !== scope(ctx) ||
		performance.now() - prior.checked >= 5 * 60_000
	)
		return;
	const native = nativeAnalyzer(new Set(options.annotations), options.onPass);
	const tasks: Context["queue"] = [];
	for (const path of changedPaths) {
		if (!Object.hasOwn(previous.analysis, path)) return;
		const analyzer = analyzerFor(path, native);
		if (!analyzer) return;
		const stat = await lstat(join(root, path)).catch(() => undefined);
		// Retain parallel recovery for large files. Hard links may affect multiple paths.
		if (!stat?.isFile() || stat.nlink !== 1 || stat.size >= largeSourceBytes)
			return;
		tasks.push({ path, analyzer });
	}
	repo.files = previous.files.slice();
	Object.assign(repo.analysis, previous.analysis);
	for (const [path, text] of prior.configs) configs.set(path, text);
	queue.push(...tasks);
	return prior;
}
