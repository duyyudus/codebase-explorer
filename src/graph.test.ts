import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { layout, neighborhood, project, tree, visible } from "./graph";
import { indexRepository } from "./server/indexer";

const { files, sites, analysis, issues } = await indexRepository(
	fileURLToPath(new URL("../tests/fixtures/storefront/", import.meta.url)),
);

const rows = tree(files);
const open = new Set(rows.filter((r) => r.count).map((r) => r.path));
test("fixture integrity", () => {
	expect(issues).toEqual([]);
	expect(Object.keys(analysis)).toHaveLength(36);
	expect(analysis["checkout/services/order.py"].definitions).toContainEqual(
		expect.objectContaining({ name: "submit", kind: "function" }),
	);
	expect(sites).toContainEqual(
		expect.objectContaining({
			from: "checkout/services/order.py",
			to: "payments/services/charge.py",
			line: 3,
			text: "from payments.services.charge import charge",
		}),
	);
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

test("focus ranks distinct neighbors and retains all sites and parents", () => {
	const sites = Array.from({ length: 20 }, (_, i) => ({
		from: "client",
		to: `lib/${i}`,
		line: i + 1,
	}));
	sites.push({ from: "lib/19", to: "client", line: 21 });
	const focus = neighborhood(
		project(sites, "client", new Set(["lib"])),
		"client",
	);
	expect(focus.hidden).toBe(4);
	expect(focus.paths.has("lib")).toBe(true);
	expect(focus.links.incoming.has("lib/19")).toBe(true);
	expect(focus.links.outgoing.has("lib/19")).toBe(true);
	const collapsed = neighborhood(project(sites, "client", new Set()), "client");
	expect(collapsed.hidden).toBe(0);
	expect(collapsed.links.outgoing.get("lib")).toHaveLength(20);
});

test("a heavily imported header still shows its own includes", () => {
	const sites = Array.from({ length: 30 }, (_, i) => ({
		from: String(i),
		to: "header",
		line: 1,
	}));
	sites.push({ from: "header", to: "z", line: 1 });
	const focus = neighborhood(project(sites, "header", new Set()), "header");
	expect(focus.links.outgoing.has("z")).toBe(true);
	expect(focus.hidden).toBe(15);
});
