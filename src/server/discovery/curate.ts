import type { Guide } from "../../guide";
import { digest } from "../indexing/source";
import { summaryCache } from "../intelligence/cache";
import { type Client, ModelError } from "../intelligence/client";

import { combinePicks } from "./combined";
import { groupedSystem, schema, system, validatePlan } from "./purpose-plan";
import { shortlist } from "./shortlist";

export { validatePlan } from "./purpose-plan";
export { shortlist } from "./shortlist";
export async function curate(
	root: string,
	guide: Guide,
	api: Client,
	url: string,
	model: string,
	signal: AbortSignal,
	refresh = false,
) {
	const { ids, prompt, compact } = shortlist(guide);
	const instructions = compact ? groupedSystem : system;
	if (!ids.size) throw new ModelError("No workflows to rank.");
	const cache = await summaryCache(root);
	try {
		const key = digest(JSON.stringify([instructions, prompt, url, model]));
		const saved = !refresh && cache?.get(key);
		signal.throwIfAborted();
		const text =
			saved ||
			(await api.complete(model, instructions, prompt, signal, schema, 4096));
		signal.throwIfAborted();
		const plan = validatePlan(text, ids, guide);
		if (!saved) cache?.put(key, text);
		return {
			...plan,
			combined: combinePicks(
				guide.workflows ?? [],
				guide.recommendations ?? [],
				plan.picks,
			),
			cached: !!saved,
			count: ids.size,
		};
	} finally {
		cache?.close();
	}
}
