import { expect, test } from "vitest";
import type { Workflow } from "../../guide";
import { actionGroups, groupPicks } from "./action-groups";
import { rank } from "./ranking";

function route(label: string, line: number, router = "r"): Workflow {
	const entry = { path: "area.py", line, label, router };
	return { title: label, entry, steps: [entry], reason: label };
}
test("member toggles release a slot, preserving both exact source actions", () => {
	const workflows = [
		route("POST /{k}/flag", 1),
		route("DELETE /{key}/flag", 2),
		...Array.from({ length: 7 }, (_, i) => route("GET /" + i, i + 3)),
	];
	workflows[0].documented = workflows[1].documented = true;
	const g = { workflows, entries: [], links: [], reading: [], components: [] };
	const picks = rank(g);
	expect(picks).toHaveLength(8);
	expect(picks[0]).toMatchObject({ index: 0, alternatives: [1] });
	expect(picks.map((p) => p.index)).not.toContain(1);
	expect(
		groupPicks(
			[{ ...picks[0], index: 1, alternatives: undefined }, picks[0]],
			workflows,
		),
	).toMatchObject([{ index: 1, alternatives: [0] }]);
	expect(
		rank({ ...g, workflows: [...workflows].reverse() }).map((p) => p.title),
	).toEqual(picks.map((p) => p.title));
});
test("keep different scopes, parameter types, reads, ambiguous bindings and bulk changes separate", () => {
	const a = route("POST /{k}/flag", 1);
	const b = route("DELETE /{id}/flag", 2);
	expect(actionGroups([a, b, { ...a }]).size).toBe(0);
	expect(
		actionGroups([a, { ...b, entry: { ...b.entry, path: "b.py" } }]).size,
	).toBe(0);
	expect(
		actionGroups([
			a,
			route(b.title, 2, "other"),
			route("DELETE /{k:int}/flag", 3),
			route("GET /{k}/flag", 4),
			route("POST /", 5),
			route("DELETE /", 6),
			route("PATCH /{id}", 7),
			route("DELETE /{id}", 8),
		]).size,
	).toBe(0);
});
test("named inverse actions need the same scope and subject", () => {
	const list = [
		"CLI · open-box → a",
		"CLI · close-box → b",
		"CLI · open-bag → c",
		"POST /x/activate",
		"POST /x/deactivate",
		"POST /y/deactivate",
		"PUT /x",
		"PATCH /x",
	].map((s, i) => route(s, i + 1));
	expect([...new Set(actionGroups(list).values())]).toEqual([
		[0, 1],
		[3, 4],
		[6, 7],
	]);
});
