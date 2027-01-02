import { expect, test } from "vitest";
import type { Guide, Workflow } from "../../guide";
import { shortlist, validatePlan } from "./curate";
import { rank } from "./ranking";
import { markDocumented, signals } from "./signals";

function catalog(names: string[]): Guide {
	const workflows = names.map((title, i): Workflow => {
		const entry = {
			path: "packages/" + i + "/app.ts",
			line: 7,
			label: title + " · executable",
		};
		return { title, entry, reason: entry.label, steps: [entry] };
	});
	return { entries: [], reading: [], links: [], components: [], workflows };
}
test("unrelated project words and verbs have no intrinsic priority", () => {
	const list = [
		"reserve",
		"cancel",
		"dispatch",
		"receive",
		"maintain",
		"deliver",
		"weigh",
		"audit",
		"price",
		"inspect",
	];
	const renamed = list.map(
		(_, i) =>
			[
				"sample",
				"regenerate",
				"tokenize",
				"decode",
				"stream",
				"load",
				"upload",
				"generate",
				"convert",
				"send",
			][i],
	);
	const indices = (g: Guide) => rank(g).map((r) => r.index);
	expect(indices(catalog(list))).toEqual(indices(catalog(renamed)));
	const guide = catalog(list);
	markDocumented(
		guide,
		"Use `inspect` for package inspection. Also see overpriced.",
	);
	expect(rank(guide)[0].title).toBe("inspect");
	expect(guide.workflows?.[8].documented).toBeUndefined();
	const first = rank(guide).map((r) => r.title);
	guide.workflows?.reverse();
	expect(rank(guide).map((r) => r.title)).toEqual(first);
});
test("count distinct callers and ignore repeated calls and internal self links", () => {
	const g = catalog(["reserve", "receive", "weigh"]);
	const [a, b, c] = g.workflows ?? [];
	c.internal = true;
	const ref = { ...c.entry, via: a.entry };
	a.steps.push(ref, ref);
	b.steps.push({ ...ref, via: b.entry });
	c.steps.push(ref);
	expect(signals(g)[2]).toMatchObject({ reach: 2, files: 1 });
	expect(signals(g)[0].sites.size).toBe(1);
});
test("model keys identify the offered workflow even when display and storage order differ", () => {
	const g = catalog(["Review", "Review", "Publish"]);
	g.recommendations = [{ index: 2, title: "Publish", why: "", capability: "" }];
	const { ids } = shortlist(g);
	expect(ids.size).toBe(3);
	const picks = [...ids.keys()].map((key, index) => ({
		key,
		index,
		title: key,
		capability: "Editing",
		why: "User action",
	}));
	expect(
		validatePlan(
			JSON.stringify({ purpose: "Publish edits", picks }),
			ids,
			g,
		).picks.map((p) => p.index),
	).toEqual([2, 0, 1]);
	expect(() =>
		validatePlan(
			JSON.stringify({
				purpose: "Publish edits",
				picks: picks.map((p) => ({ ...p, key: "unknown" })),
			}),
			ids,
			g,
		),
	).toThrow();
});
test("prefer a documented executable over a long example and match direct directory links only", () => {
	const g = catalog(["alpha", "beta", "gamma"]);
	const [a, b, c] = g.workflows ?? [];
	a.steps.push(
		...Array.from({ length: 12 }, (_, line) => ({
			path: "lib/" + line,
			line,
			label: "operation",
			via: a.entry,
		})),
	);
	a.publicCalls = 12;
	markDocumented(g, "Use beta [Guide](./packages/2/README.md#start)");
	expect(c.documentationLink).toBe(true);
	expect(b.documentationLink).toBeUndefined();
	expect(rank(g)[0].title).toBe("beta");
});
test("package metadata gives an otherwise unremarkable entry priority", () => {
	const g = catalog(["a", "b"]);
	const [, b] = g.workflows ?? [];
	b.packageTarget = true;
	expect(rank(g)[0].index).toBe(1);
});
