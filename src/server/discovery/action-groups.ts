import type { PickedWorkflow, Workflow } from "../../guide";

// These pairs describe a relationship only. Neither polarity gets a score bonus.
const opposites = new Map<string, string>();
for (const pair of [
	"enable disable",
	"start stop",
	"open close",
	"lock unlock",
	"attach detach",
	"connect disconnect",
	"subscribe unsubscribe",
	"activate deactivate",
	"install uninstall",
	"encode decode",
	"add remove",
	"login logout",
]) {
	for (const verb of pair.split(" ")) opposites.set(verb, pair);
}

type Evidence = { key: string; variant: string };
function evidence(w: Workflow): Evidence | undefined {
	const { path, label, router } = w.entry;
	const route = label.match(/^(POST|PUT|PATCH|DELETE) (\/\S*)$/);
	if (route && router) {
		// Preserve parameter type, case, collection vs member, and router identity.
		const parts = route[2].replace(/\{\w+(:[^}]+)?\}/g, "{$1}").split("/");
		const last = parts.at(-1) ?? "";
		const pair = opposites.get(last);
		// A collection POST and a bulk DELETE can have different subjects. Only
		// pair opposite writes on a named sub-resource of an identified member.
		if (pair) {
			parts.pop();
			return {
				key: JSON.stringify([path, router, parts, pair, route[1]]),
				variant: last,
			};
		}
		const update = route[1] === "PATCH" || route[1] === "PUT";
		if (
			!update &&
			(!last || last.startsWith("{") || !parts.at(-2)?.startsWith("{"))
		)
			return;
		return {
			key: JSON.stringify([path, router, parts, update ? "update" : "toggle"]),
			variant: route[1],
		};
	}
	// Only compare named peers in the same file and entry kind. A shared
	// capability, path prefix or common helper alone is insufficient.
	const cli = label.match(/^CLI · (.+?) → /)?.[1];
	const executable = label.match(/^(.+) · executable$/)?.[1];
	const name = cli ?? executable ?? (w.internal ? w.title : undefined);
	if (!name) return;
	const words = name
		.replace(/([a-z])([A-Z])/g, "$1 $2")
		.toLowerCase()
		.split(/[._\s-]+/)
		.filter(Boolean);
	const verbs = words.filter((word) => opposites.has(word));
	if (verbs.length !== 1 || words.length < 2) return;
	const variant = verbs[0];
	const key = JSON.stringify([
		path,
		cli ? "cli" : executable ? "executable" : "operation",
		words.map((word) => opposites.get(word) ?? word),
	]);
	return { key, variant };
}

export function actionGroups(list: Workflow[]) {
	const buckets = new Map<string, Map<string, number[]>>();
	list.forEach((w, index) => {
		const match = evidence(w);
		if (!match) return;
		const bucket = buckets.get(match.key) ?? new Map<string, number[]>();
		const ids = bucket.get(match.variant) ?? [];
		ids.push(index);
		bucket.set(match.variant, ids);
		buckets.set(match.key, bucket);
	});
	const groups = new Map<number, number[]>();
	for (const bucket of buckets.values()) {
		// Repeated bindings or overloads make pairing ambiguous.
		if (bucket.size < 2 || [...bucket.values()].some((ids) => ids.length !== 1))
			continue;
		const members = [...bucket.values()]
			.flat()
			.sort(
				(a, b) =>
					list[a].entry.line - list[b].entry.line ||
					list[a].entry.label.localeCompare(list[b].entry.label),
			);
		for (const i of members) groups.set(i, members);
	}
	return groups;
}

export function groupPicks(picks: PickedWorkflow[], list: Workflow[]) {
	const groups = actionGroups(list),
		seen = new Set<number>();
	return picks.flatMap((p) => {
		if (seen.has(p.index)) return [];
		const members = groups.get(p.index);
		if (!members) return [p];
		for (const i of members) seen.add(i);
		return [{ ...p, alternatives: members.filter((i) => i !== p.index) }];
	});
}
