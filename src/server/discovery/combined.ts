import type { PickedWorkflow, Workflow } from "../../guide";
import { groupPicks } from "./action-groups";
import { hasApplicationEntry } from "./purpose";
import { entryKind, isDeclared } from "./signals";

// The static ranker always fills its eight slots, even when only call structure
// separates the candidates. Count its vote when the README demonstrates the
// action or names its resource. Commands, launchers and matched clients are how
// people reach an application, but say little about a library's main API. Other
// static picks can only fill slots the model left open.
function corroborated(w: Workflow, application: boolean) {
	return (
		w.purposeSignal === "example" ||
		w.purposeSignal === "operation" ||
		!!w.readmeRoute ||
		(!!w.resource?.mentioned && !w.resource.restricted) ||
		(application && isDeclared(entryKind(w)))
	);
}

// Use at most one vote per ranker per catalog entry. The evidence bonus is
// half of one midpoint vote, never recursive and never a third full vote.
export function combinePicks(
	list: Workflow[],
	baseline: PickedWorkflow[],
	ai: PickedWorkflow[],
) {
	const limit = 8;
	const application = hasApplicationEntry(list);
	const votes = new Map<
		number,
		{ pick: PickedWorkflow; score: number; shared: boolean }
	>();
	// AI order breaks exact ties, retaining its explanation for shared actions.
	for (const ranking of [ai, baseline]) {
		const seen = new Set<number>();
		for (const [position, pick] of ranking.slice(0, limit).entries()) {
			const index = pick.index;
			if (!list[index] || seen.has(index)) continue;
			seen.add(index);
			const existing = votes.get(index);
			const counts = ranking === ai || corroborated(list[index], application);
			votes.set(index, {
				pick: existing?.pick ?? pick,
				score:
					(existing?.score ?? 0) + (counts ? 1 / (limit + position + 1) : 0),
				shared: !!existing,
			});
		}
	}
	const shared = [...votes.values()]
		.filter((v) => v.shared)
		.map((v) => list[v.pick.index]);
	for (const vote of votes.values()) {
		if (vote.shared) continue;
		const w = list[vote.pick.index];
		const related = shared.some((peer) => {
			// Match the full mounted router identity and require actual client
			// evidence on both sides. A resource name by itself is insufficient.
			if (
				w.resource &&
				w.resource.key === peer.resource?.key &&
				w.reason.startsWith("Matched client and route") &&
				peer.reason.startsWith("Matched client and route")
			)
				return true;
			const caller = w.entry.via?.path;
			return !!caller && caller === peer.entry.via?.path;
		});
		if (related) vote.score += 1 / (3 * limit);
	}
	const sorted = [...votes.values()]
		.sort((a, b) => b.score - a.score)
		.map((v) => v.pick);
	return groupPicks(sorted, list).slice(0, limit);
}
