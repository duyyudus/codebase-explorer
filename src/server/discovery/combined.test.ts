import { expect, test } from "vitest";
import type { Workflow } from "../../guide";
import { combinePicks } from "./combined";
import { describeResources } from "./resources";

const workflows = (size: number): Workflow[] =>
	Array.from({ length: size }, (_, i) => {
		const entry = { label: "step" + i, path: i + ".py", line: 2 };
		return { entry, reason: entry.label, title: entry.label, steps: [entry] };
	});
// Make every static pick count, isolating the rest of the voting rules.
const backed = (list: Workflow[]) => {
	for (const w of list) w.readmeRoute = true;
	return list;
};
const picks = (...indices: number[]) =>
	indices.map((index) => ({
		index,
		title: "step" + index,
		why: "evidence",
		capability: "Flow",
	}));
test("one vote per list, consensus first, stable model tie break and no invented entries", () => {
	const list = backed(workflows(6));
	const a = picks(0, 1, 2, 2, 80),
		b = picks(3, 1, 4);
	b[1].why = "model reason";
	const combined = combinePicks(list, a, b);
	expect(combined.map((p) => p.index)).toEqual([1, 3, 0, 4, 2]);
	expect(combined[0].why).toBe("model reason");
	expect(a[1].why).toBe("evidence");
	expect(combinePicks([], [], [])).toEqual([]);
});
test("call-site corroboration needs an agreed workflow and cannot cascade", () => {
	const list = backed(workflows(12));
	for (const i of [0, 8])
		list[i].entry.via = { path: "caller.py", line: i + 1, label: "run" };
	const a = picks(0, 1, 2, 3, 4, 5, 6, 7),
		b = picks(0, 9, 10, 11, 8);
	const out = combinePicks(list, a, b);
	expect(out).toHaveLength(8);
	expect(out[1].index).toBe(8);
	expect(combinePicks(list, a, picks(9, 10, 11, 8))[0].index).toBe(9);
});
test("router evidence requires a confirmed match on the same mounted resource", () => {
	const list = workflows(5);
	for (const i of [0, 4]) {
		list[i].entry = {
			path: "routes.py",
			label: i ? "POST /" : "GET /",
			line: i + 1,
			router: "r",
			routeScope: "api",
			routePaths: ["/items/"],
		};
		list[i].reason = "Matched client and route · " + list[i].entry.label;
	}
	describeResources(list, "");
	const second = () =>
		combinePicks(list, picks(0, 1, 2), picks(0, 3, 4))[1].index;
	expect(second()).toBe(4);
	list[4].reason = "POST /";
	expect(second()).toBe(3);
	list[4].reason = "Matched client and route · POST /";
	list[4].entry.routeScope = "other";
	describeResources(list, "");
	expect(second()).toBe(3);
});
test("opposite operations retain alternatives and occupy a single card", () => {
	const list = workflows(3);
	for (const i of [0, 1])
		list[i].entry = {
			path: "a.py",
			line: i + 1,
			label: "CLI · " + (i ? "close" : "open") + "-gate → main",
		};
	const out = combinePicks(list, picks(0, 2), picks(1));
	expect(out.map((p) => p.index)).toEqual([1, 2]);
	expect(out[0].alternatives).toEqual([0]);
});
test("static picks without repository evidence only fill slots the model left open", () => {
	const list = workflows(12);
	const full = picks(0, 1, 2, 3, 4, 5, 6, 7);
	const order = (ai: ReturnType<typeof picks>, baseline = picks(8, 7, 9)) =>
		combinePicks(list, baseline, ai).map((p) => p.index);
	expect(order(full)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
	expect(order(picks(0, 1, 2, 3, 4))).toEqual([0, 1, 2, 3, 4, 8, 7, 9]);
	list[8].purposeSignal = "example";
	expect(order(full)).toEqual([0, 8, 1, 2, 3, 4, 5, 6]);
	// A shared name or class alone is weaker than usage of the action itself.
	list[8].purposeSignal = "constructor";
	expect(order(full)).not.toContain(8);
});
test("documented resources count, and declared commands only in applications", () => {
	const list = workflows(9);
	const order = () =>
		combinePicks(list, picks(8), picks(0, 1, 2, 3, 4, 5, 6, 7)).map(
			(p) => p.index,
		);
	list[8].entry.label = "CLI · serve → main";
	expect(order()).not.toContain(8);
	list[7].entry.router = "app";
	expect(order()).toContain(8);
	list[8].entry.label = "GET /items";
	expect(order()).not.toContain(8);
	list[8].resource = {
		key: "items",
		name: "items",
		shape: "collection",
		operations: 1,
		clients: 0,
		related: 0,
		mentioned: true,
		restricted: false,
	} as Workflow["resource"];
	expect(order()).toContain(8);
	if (list[8].resource) list[8].resource.restricted = true;
	expect(order()).not.toContain(8);
});
