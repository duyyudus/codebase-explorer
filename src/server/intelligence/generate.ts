import type { Snapshot } from "../../index-model";
import type { Context, Selection } from "../../intelligence";
import { overview } from "../../overview";
import { digest } from "../indexing/source";
import { adaptive, adaptiveMode } from "./adaptive";
import { summaryCache } from "./cache";
import { type Client, ModelError } from "./client";
import { explain, format, prompt, system, validate } from "./explain";
import { type Plan, plan, summarize } from "./hierarchy";
import { overviewKey } from "./saved";
import type { Schedule } from "./schedule";

function size(n: Plan): number {
	return 1 + n.children.reduce((s, c) => s + size(c), 0);
}
export async function generate(
	root: string,
	repo: Snapshot,
	selection: Selection,
	options: {
		api: Client;
		url: string;
		model: string;
		signal: AbortSignal;
		directory?: string;
		fresh?: () => boolean;
		progress?: (message: string) => void;
		refresh?: boolean;
		queue?: Schedule;
		step?: () => Promise<Context>;
	},
) {
	const { api, url, model, signal, progress } = options;
	function check() {
		signal.throwIfAborted();
		if (options.fresh && !options.fresh())
			throw new ModelError("Repository changed. Try again.");
	}
	check();
	const detailed = adaptiveMode(selection.mode)
		? await adaptive(root, repo, selection, options.directory)
		: undefined;
	check();
	const tree = detailed?.tree ?? plan(repo, selection);
	if (options.step) {
		if (
			selection.symbol === undefined ||
			!selection.path ||
			selection.mode !== "direct"
		)
			throw new ModelError("Select a function for step analysis.");
		tree.prepared = await options.step();
		tree.files = [...new Set(tree.prepared.evidence.map((e) => e.path))];
		tree.label = tree.prepared.subject;
		check();
	}
	const sampled = new Set<string>();
	const total = size(tree);
	let completed = 0,
		hits = 0;
	const cache = await summaryCache(root, options.directory);
	const ids = new Map<Plan, string>();
	try {
		const result = await summarize(
			root,
			repo,
			tree,
			async (data, node) => {
				check();
				for (const e of data.evidence) sampled.add(e.path);
				const key = digest(
					JSON.stringify([
						url,
						model,
						system(data),
						format(data.evidence.length),
						prompt(data),
						node.files
							.slice(0, node.steps ? 5 : 3)
							.map((p) => repo.analysis[p].sourceHash),
						node.children.map((n) => ids.get(n)),
					]),
				);
				ids.set(node, key);
				const current = `${++completed}/${total} · ${node.label}`;
				const stored = !options.refresh && cache?.get(key);
				if (stored) {
					try {
						const value = validate(data, stored);
						hits++;
						progress?.(`Reused ${current}`);
						return value;
					} catch {
						/* Ignore invalid cached citations. */
					}
				}
				progress?.(`Generating ${current}`);
				const answer = await explain(api, model, data, signal);
				check();
				cache?.put(
					key,
					JSON.stringify({
						summary: answer.summary,
						citations: answer.citations.map(
							(e) => data.evidence.indexOf(e) + 1,
						),
					}),
				);
				return answer;
			},
			options.queue,
		);
		check();
		if (!selection.path && selection.symbol === undefined)
			cache?.put(overviewKey(repo), JSON.stringify(overview(result, model)));
		return {
			...result,
			hits,
			total,
			coverage: detailed
				? { ...detailed.coverage, files: sampled.size }
				: undefined,
		};
	} finally {
		cache?.close();
	}
}
