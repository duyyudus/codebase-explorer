import type { PickedWorkflow, Workflow } from "../../guide";
import { groupPicks } from "./action-groups";

type Plan = { purpose: string; picks: PickedWorkflow[]; support: number[] };
const limit = 8;

// Hosted models rarely repeat an answer exactly. Merge several by position so
// that actions most answers agree on stay and one-off picks drop out.
export function mergePlans(plans: Plan[], list: Workflow[]): Plan {
	if (plans.length === 1) return plans[0];
	const votes = new Map<number, { pick: PickedWorkflow; score: number }>();
	for (const { picks } of plans)
		for (const [position, pick] of picks.entries()) {
			const vote = votes.get(pick.index) ?? { pick, score: 0 };
			vote.score += 1 / (limit + position + 1);
			votes.set(pick.index, vote);
		}
	const sorted = [...votes.values()]
		.sort((a, b) => b.score - a.score)
		.map((v) => v.pick);
	const picks = groupPicks(sorted, list).slice(0, limit);
	const chosen = new Set(picks.map((p) => p.index));
	// Keep one coherent purpose, from the answer closest to the merged result.
	const agreement = (p: Plan) =>
		p.picks.filter((pick) => chosen.has(pick.index)).length;
	const closest = plans.reduce((a, b) => (agreement(b) > agreement(a) ? b : a));
	return {
		purpose: closest.purpose,
		picks,
		support: closest.support.filter(
			(i) => !picks.some((p) => p.index === i || p.alternatives?.includes(i)),
		),
	};
}
