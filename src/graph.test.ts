import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import {
	anchors,
	assignments,
	layout,
	rowBox,
	stride,
	width,
} from "./features/map/layout";
import { route } from "./features/map/routing";
import { neighborhood, project } from "./graph/dependencies";
import { tree, visible } from "./graph/tree";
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

test("masonry fills shorter columns and keeps assignments across nested toggles", () => {
	const rows = tree([
		...Array.from({ length: 12 }, (_, i) => `a/${i}.ts`),
		...Array.from({ length: 85 }, (_, i) => `b/sub/${i}.py`),
		"c/x",
		"d/y",
		"e/z",
		"f/w",
		"g/u",
	]);
	const initial = layout(rows, new Set(["a", "b"]), stride * 4);
	const fixed = assignments(initial);
	const after = layout(rows, new Set(["a", "b", "b/sub"]), stride * 4, fixed);
	expect(after[1].x).toBe(initial[1].x);
	expect(after[2].x).toBe(initial[2].x + 2 * stride);
	expect(after[2].y).toBe(initial[2].y);
	expect(initial[4].x).toBe(initial[2].x);
	expect(initial[4].y).toBeLessThan(initial[0].h);
	expect(after[1].columns).toBe(3);
	expect(after[0]).toEqual(initial[0]);
	for (const [i, a] of after.entries()) {
		for (const b of after.slice(i + 1)) {
			expect(
				a.x + a.w <= b.x ||
					b.x + b.w <= a.x ||
					a.y + a.h <= b.y ||
					b.y + b.h <= a.y,
			).toBe(true);
		}
	}
	expect(layout(rows, new Set(["a", "b"]), stride * 4, fixed)).toEqual(initial);
});
test("column-major file positions determine dependency endpoints and search anchors", () => {
	const cards = layout(
		tree(Array.from({ length: 90 }, (_, i) => `pkg/${i}.h`)),
		new Set(["pkg"]),
	);
	const card = cards[0];
	expect(card.columns).toBe(3);
	expect(card.w).toBe(2 * stride + width);
	expect(rowBox(card, 31).top).toBe(rowBox(card, 1).top);
	const points = anchors(cards);
	expect(points.get("pkg/30.h")?.x).toBe(stride);
	expect(points.get("pkg/89.h")?.x).toBe(2 * stride);
	expect(
		new Set([...points.values()].map((p) => [p.x, p.mid].join(","))).size,
	).toBe(91);
	for (const [a, b] of [
		["pkg/0.h", "pkg/89.h"],
		["pkg/89.h", "pkg/0.h"],
		["pkg/1.h", "pkg/30.h"],
	]) {
		const line = route(cards, points, a, b, false);
		expect(line).toContain(` V${points.get(b)?.mid} H`);
	}
});
test("wider workspaces allow more top-level columns", () => {
	const flat = tree(Array.from({ length: 12 }, (_, i) => String(i)));
	const columns = (w: number) =>
		new Set(layout(flat, new Set(), w).map((c) => c.x)).size;
	expect(columns(1500)).toBeGreaterThan(columns(700));
});

test("a wide right neighbor never forces expansion below it", () => {
	const rows = tree([
		"a/file",
		...["common", "src"].flatMap((name) =>
			Array.from({ length: 50 }, (_, i) => `${name}/${i}`),
		),
		"tests/file",
		"tools/file",
	]);
	const base = layout(rows, new Set(), stride * 2);
	const pinned = assignments(base);
	const before = layout(rows, new Set(["common"]), stride * 2, pinned);
	const after = layout(rows, new Set(["common", "src"]), stride * 2, pinned);
	expect(after[2]).toMatchObject({
		x: before[2].x,
		y: before[2].y,
		columns: 2,
	});
	expect(after[1]).toMatchObject({ x: before[1].x + stride, y: before[1].y });
	expect(after[0]).toEqual(before[0]);
	expect(after[4].y).toBeGreaterThan(before[4].y);
	expect(after[4].x).toBe(before[4].x);
});
