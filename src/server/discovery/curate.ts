import type { Guide } from "../../guide";
import { digest } from "../indexing/source";
import { summaryCache } from "../intelligence/cache";
import { type Client, ModelError } from "../intelligence/client";

import { combinePicks } from "./combined";
import { groupedSystem, schema, system, validatePlan } from "./purpose-plan";
import { shortlist } from "./shortlist";
import { mergePlans } from "./votes";

export { validatePlan } from "./purpose-plan";
export { shortlist } from "./shortlist";

// Some models reason before answering, which counts against this limit. The
// answer itself stays far smaller.
const maxOutput = 16384;

export async function curate(
	root: string,
	guide: Guide,
	api: Client,
	url: string,
	model: string,
	signal: AbortSignal,
	{ refresh = false, votes = 1 }: { refresh?: boolean; votes?: number } = {},
) {
	const { ids, prompt, compact } = shortlist(guide);
	const instructions = compact ? groupedSystem : system;
	if (!ids.size) throw new ModelError("No workflows to rank.");
	const cache = await summaryCache(root);
	try {
		const ask = async (attempt: number) => {
			const parts = [instructions, prompt, url, model];
			// The first answer is shared with single requests.
			const key = digest(JSON.stringify(attempt ? [...parts, attempt] : parts));
			const saved = refresh ? undefined : cache?.get(key);
			const text =
				saved ||
				(await api.complete(
					model,
					instructions,
					prompt,
					signal,
					schema,
					maxOutput,
				));
			signal.throwIfAborted();
			const plan = validatePlan(text, ids, guide);
			if (!saved) cache?.put(key, text);
			return { plan, text, saved: !!saved };
		};
		signal.throwIfAborted();
		const settled = await Promise.allSettled(
			Array.from({ length: votes }, (_, attempt) => ask(attempt)),
		);
		signal.throwIfAborted();
		const answers = settled.flatMap((r) =>
			r.status === "fulfilled" ? [r.value] : [],
		);
		if (!answers.length)
			throw settled.find((r) => r.status === "rejected")?.reason;
		const plan = mergePlans(
			answers.map((a) => a.plan),
			guide.workflows ?? [],
		);
		return {
			...plan,
			combined: combinePicks(
				guide.workflows ?? [],
				guide.recommendations ?? [],
				plan.picks,
			),
			answers: answers.length,
			identical:
				answers.length > 1 && answers.every((a) => a.text === answers[0].text),
			cached: answers.every((a) => a.saved),
			count: ids.size,
		};
	} finally {
		cache?.close();
	}
}
