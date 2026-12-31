import { expect, test } from "vitest";
import type { Context } from "../../intelligence";
import { validate } from "./explain";

test("map only valid IDs to original evidence", () => {
	const data: Context = {
		subject: "x",
		sampled: false,
		evidence: [{ path: "a.py", line: 7, kind: "source", text: "print(1)" }],
	};
	expect(
		validate(data, '{"summary":"prints","citations":[1,1]}').citations,
	).toEqual(data.evidence);
	for (const ids of [[], [0], [2], ["1"], [1.5]])
		expect(() =>
			validate(data, JSON.stringify({ summary: "bad", citations: ids })),
		).toThrow();
});
