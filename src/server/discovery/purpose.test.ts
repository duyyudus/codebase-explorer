import { expect, test } from "vitest";
import type { Guide, Workflow } from "../../guide";
import { rank } from "./ranking";
import { markDocumented } from "./signals";

function catalog(...labels: string[]): Guide {
	const workflows: Workflow[] = labels.map((label, i) => {
		const entry = { label, path: "src/main.py", line: i + 1 };
		return { title: label, entry, reason: label, steps: [entry] };
	});
	return { workflows, entries: [], reading: [], links: [], components: [] };
}
test("follow example receivers and explain a primary action above support methods", () => {
	const guide = catalog(
		"Public API · Printer.reset",
		"Public API · Press.reset",
		"Public API · Press.publish",
	);
	markDocumented(guide, "~~~python\njob = lib.Press()\njob.publish()\n~~~");
	expect(guide.workflows?.map((w) => w.purposeSignal)).toEqual([
		undefined,
		"constructor",
		"example",
	]);
	expect(rank(guide)[0]).toMatchObject({
		index: 2,
		why: expect.stringContaining("README example"),
	});
});
test("ignore quoted calls, declarations, comments and stale receiver bindings", () => {
	const guide = catalog("Public API · spool", "Public API · Press.run");
	markDocumented(
		guide,
		'~~~\ndef spool(): pass\n"spool()" # spool()\njob = Press()\n~~~\n~~~\njob.run()\n~~~',
	);
	expect(guide.workflows?.map((w) => w.purposeSignal)).toEqual([
		undefined,
		"constructor",
	]);
	markDocumented(guide, "");
	expect(guide.workflows?.every((w) => !w.purposeSignal)).toBe(true);
});
test("prefer a named service operation to an incidental package call", () => {
	const guide = catalog("Public API · helper", "POST /preview", "GET /metrics");
	const [, preview, metrics] = guide.workflows ?? [];
	preview.title = "Preview";
	preview.entry.router = "router";
	metrics.title = "Metrics";
	metrics.entry.router = "router";
	markDocumented(
		guide,
		"Preview documents. Preview a draft before publishing.\n~~~\nhelper()\n~~~",
	);
	expect(guide.workflows?.map((w) => w.purposeSignal)).toEqual([
		undefined,
		"operation",
		undefined,
	]);
	expect(rank(guide)[0].index).toBe(1);
});
test("match verb and object together for a client example", () => {
	const guide = catalog("POST /ship", "POST /send");
	const [first, second] = guide.workflows ?? [];
	first.title = "Ship package";
	second.title = "Ship order";
	first.entry.router = second.entry.router = "router";
	markDocumented(guide, "~~~\norder.ship()\n~~~");
	expect(guide.workflows?.map((w) => w.purposeSignal)).toEqual([
		undefined,
		"example",
	]);
});
