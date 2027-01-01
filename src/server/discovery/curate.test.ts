import { expect, test } from "vitest";
import { shortlist, validatePicks } from "./curate";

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
	const pick = {
		title: "Read",
		why: "Read inputs",
		capability: "Inputs",
		index: 0,
	};
	expect(
		validatePicks(
			JSON.stringify({ picks: [{ ...pick, index: 999 }, pick, pick] }),
			new Set([0]),
		),
	).toEqual([pick]);
	expect(() => validatePicks("not json", ids)).toThrow();
	expect(() => validatePicks(JSON.stringify({ picks: [pick] }), ids)).toThrow();
});
