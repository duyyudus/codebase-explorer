import { expect, test } from "vitest";
import { layout, project, tree, visible } from "./graph";
import { files, sites } from "./storefront";

const rows = tree(files);
const open = new Set(rows.filter((r) => r.count).map((r) => r.path));
test("fixture integrity", () => {
	expect(new Set(files).size).toBe(36);
	expect(sites).toHaveLength(80);
	expect(
		sites.filter((s) => s.from.split("/")[0] !== s.to.split("/")[0]),
	).toHaveLength(51);
});
test("grouping preserves sites and excludes internal edges", () => {
	const all = project(sites, "checkout", new Set());
	expect(all.outgoing.get("payments")).toHaveLength(2);
	expect(all.outgoing.has("checkout")).toBe(false);
	expect([...all.outgoing.values()].flat()).toEqual(
		expect.arrayContaining(
			[...project(sites, "checkout", open).outgoing.values()].flat(),
		),
	);
	expect(project(sites, "", open).incoming.size).toBe(0);
	expect(project(sites, "", open).outgoing.size).toBe(0);
});
test("cycle and independent expansion", () => {
	const id = "inventory/storage/items.py";
	const links = project(sites, id, open);
	for (const group of [links.incoming, links.outgoing])
		expect(group.has("inventory/storage/queries.py")).toBe(true);
	const partial = new Set(open);
	partial.delete("inventory/storage");
	expect(visible(id, partial)).toBe("inventory/storage");
	expect(visible("checkout/services/order.py", partial)).toBe(
		"checkout/services/order.py",
	);
	expect(layout(tree(["loose.py"]), partial)[0].rows[0].path).toBe("loose.py");
});
