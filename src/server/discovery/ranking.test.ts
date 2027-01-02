import { expect, test } from "vitest";
import type { Workflow } from "../../guide";
import { rank } from "./ranking";

function make(title: string): Workflow {
	const entry = { path: title + ".py", line: 1, label: "POST /" + title };
	return { title, entry, steps: [entry], reason: entry.label };
}
test("favor streaming routes over health checks, retain raw order and bound results", () => {
	const send = make("Send message");
	send.steps = [{ ...send.entry, label: "SSE client" }, send.entry];
	const workflows = [
		make("Health"),
		...Array.from({ length: 16 }, (_, i) => ({
			...make("task" + i),
			capability: "Group" + i,
			steps: [send.entry, send.entry],
		})),
		send,
	];
	const guide = {
		entries: [],
		reading: [],
		components: [],
		links: [],
		workflows,
	};
	const results = rank(guide);
	expect(results[0].title).toBe(send.title);
	expect(results).toHaveLength(8);
	expect(new Set(results.map((r) => r.index)).size).toBe(8);
	expect(workflows[0].title).toBe("Health");
	expect(rank(guide)).toEqual(results);
});
test("a decorated verb mentioned in prose does not outweigh a declared launcher", () => {
	const workflows = ["CLI · run", "CLI · orchard → main"].map((label) => {
		const entry = { path: "a.py", line: 1, label };
		return {
			title: label,
			entry,
			steps: [entry],
			reason: label,
			documented: true,
		};
	});
	expect(
		rank({ entries: [], reading: [], components: [], links: [], workflows })[0]
			.index,
	).toBe(1);
});
