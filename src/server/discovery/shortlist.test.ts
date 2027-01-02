import { expect, test } from "vitest";
import type { Guide, Workflow } from "../../guide";
import { groupedSystem, system } from "./purpose-plan";
import { shortlist } from "./shortlist";
import { markDocumented } from "./signals";

function action(path: string, line: number, label: string): Workflow {
	return {
		title: label,
		entry: { path, line, label },
		reason: label,
		steps: [],
	};
}
const guide = (workflows: Workflow[]): Guide => ({
	entries: [],
	reading: [],
	components: [],
	links: [],
	workflows,
});
const methods = (classes: number, each: number) =>
	Array.from({ length: classes * each }, (_, i) => {
		const owner = Math.floor(i / each);
		return action(
			"lib/part" + owner + ".py",
			i + 1,
			"Public API · Part" + owner + ".step" + (i % each),
		);
	});

test("small catalogs keep plain rows", () => {
	const { compact, ids, prompt } = shortlist(guide(methods(4, 5)));
	expect(compact).toBe(false);
	expect(ids.size).toBe(20);
	expect(JSON.parse(prompt).rows).toHaveLength(20);
});
test("large catalogs name each location once and offer more actions in the same budget", () => {
	const g = guide(methods(20, 15));
	const { compact, ids, prompt } = shortlist(g);
	expect(compact).toBe(true);
	expect(ids.size).toBe(256);
	expect(Buffer.byteLength(prompt)).toBeLessThan(14000);
	const { groups } = JSON.parse(prompt) as {
		groups: [string, ...[string, string][]][];
	};
	expect(new Set(groups.map((x) => x[0])).size).toBe(groups.length);
	// Every key must still identify the action shown next to it.
	for (const [location, ...rows] of groups)
		for (const [key, name] of rows) {
			const entry = g.workflows?.[ids.get(key) ?? -1].entry;
			const [path, owner] = location.split(" ");
			expect(entry?.path).toBe(path);
			expect(entry?.label).toBe("Public API · " + owner + "." + name);
		}
});
test("routes that alias one handler take one row", () => {
	const aliases = ["/a", "/b", "/c"].map((url) =>
		action("app.py", 900, "POST " + url),
	);
	const { ids } = shortlist(guide([...aliases, ...methods(10, 15)]));
	const offered = [...ids.values()];
	expect(offered.filter((i) => i < 3)).toHaveLength(1);
	expect(offered).toHaveLength(151);
});
test("the grouped instructions describe groups and keep every other rule", () => {
	expect(groupedSystem).toContain("Groups are [location,");
	expect(groupedSystem).not.toContain("Rows are");
	// Both formats send these tags, so both must explain them.
	for (const text of [system, groupedSystem])
		expect(text).toContain("Static evidence tags: example means");
	expect(groupedSystem.split("\n")[1]).toBe(system.split("\n")[1]);
});
test("naming a file does not document every library symbol in it", () => {
	const g = guide([
		action("lib/low.py", 1, "Public API · obscure"),
		action("lib/low.py", 9, "low"),
	]);
	markDocumented(g, "See [bindings](lib/low.py).");
	expect(g.workflows?.map((w) => w.documented)).toEqual([undefined, true]);
});
