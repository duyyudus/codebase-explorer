import { expect, test } from "vitest";
import { shortlist, validatePlan } from "./curate";

test("bound model input and accept only distinct offered IDs", () => {
	const entry = { path: "a.py", label: "CLI", line: 1 };
	const { prompt, ids } = shortlist({
		entries: [],
		links: [],
		components: [],
		reading: [],
		workflows: Array(300).fill({
			title: "候".repeat(200),
			entry,
			reason: "entry",
			steps: [entry],
		}),
	});
	expect(Buffer.byteLength(prompt)).toBeLessThan(16000);
	expect(ids.size).toBeLessThan(128);
	const guide = {
		entries: [],
		reading: [],
		components: [],
		links: [],
		workflows: ["Read", "Write", "Close"].map((title, i) => ({
			title,
			entry: { ...entry, line: i + 1 },
			reason: "entry",
			steps: [],
		})),
	};
	const offered = new Map([
		["a", 0],
		["b", 1],
	]);
	const read = { key: "a", title: "invented", index: 2, why: "Read inputs" };
	const plan = JSON.stringify({
		purpose: "Edit files",
		picks: [{ ...read, key: "absent" }, read, read, { key: "b", why: "Save" }],
		support: ["a", "absent"],
	});
	const result = validatePlan(plan, offered, guide);
	expect(result.picks.map((p) => [p.index, p.title])).toEqual([
		[0, "Read"],
		[1, "Write"],
	]);
	expect(result.support).toEqual([]);
	const small = validatePlan(
		JSON.stringify({
			purpose: "Edit files",
			picks: [read],
			support: ["b", "b"],
		}),
		offered,
		guide,
	);
	expect(small.picks).toHaveLength(1);
	expect(small.support).toEqual([1]);
	expect(() => validatePlan("not json", offered, guide)).toThrow();
	expect(() =>
		validatePlan(
			JSON.stringify({ purpose: "", picks: [read] }),
			offered,
			guide,
		),
	).toThrow();
	expect(() =>
		validatePlan(
			JSON.stringify({ purpose: "Edit", picks: [read] }),
			offered,
			guide,
		),
	).toThrow();
});

test("keep cited support separate and avoid exposing source snippets", () => {
	const workflows = Array.from({ length: 10 }, (_, i) => ({
		title: "Task " + i,
		reason: "Private text",
		steps: [],
		entry: { label: "handler", path: "router.py", line: i + 1 },
	}));
	const guide = {
		entries: [],
		reading: [],
		components: [],
		links: [],
		workflows,
	};
	const { ids, prompt } = shortlist(guide);
	expect(prompt).not.toContain("Private text");
	const picks = Array.from(ids.keys())
		.slice(0, 8)
		.map((key) => ({ key, why: "Core operation" }));
	const result = validatePlan(
		JSON.stringify({
			purpose: "Manage tasks",
			picks,
			support: ["1", "9", "9", "10", "unknown"],
		}),
		ids,
		guide,
	);
	expect(result.support).toEqual([8, 9]);
});
