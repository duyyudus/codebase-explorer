import { expect, test } from "@playwright/test";
import { indexRepository } from "../src/server/indexer";

test("mixed repository exposes folder and file coverage with local links", async ({
	page,
}) => {
	const repo = await indexRepository("tests/fixtures/mixed");
	await page.route("**/api/index", (route) => route.fulfill({ json: repo }));
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	const panel = page.locator("aside");
	await expect(panel.locator(".coverage")).toContainText("8 / 9");
	await expect(panel.locator(".coverage")).toContainText("100.0% of 8");
	await panel.locator('.category[data-state="Tree only"]').click();
	await expect(page.locator(".row.highlight")).toHaveCount(1);
	await panel.locator(".matchList").getByText("client/chart.css").click();
	await expect(panel.locator("h2")).toHaveText("chart.css");
	await page.keyboard.press("Escape");
	await page.getByRole("button", { name: "Fit map" }).click();
	const click = (name: string) =>
		page.getByRole("button", { name, exact: true }).first().click();
	await click("client");
	await expect(panel.locator(".coverage")).toContainText("2 / 3");
	await click("All files");
	await click("client/chart.ts");
	await expect(panel).toContainText("TypeScript");
	await expect(panel).toContainText("client/format.js");
	await click("client/chart.css");
	await expect(panel).toContainText("Tree only");
	await click("native/stats.cpp");
	await expect(panel).toContainText("C++");
	await expect(panel).toContainText("include/stats.hpp");
	await expect(panel).toContainText("include/mean.h");
	await click("native/mean.c");
	await expect(panel).toContainText("include/mean.h");
	await click("server/api.py");
	await expect(panel).toContainText("server/stats.py");
});

test("dense maps reveal off-screen rows and preserve hidden importer access", async ({
	page,
}) => {
	const files = Array.from({ length: 1000 }, (_, i) => `lib/item${i}.ts`);
	const target = "lib/item999.ts";
	const repo = {
		name: "dense",
		files,
		analysis: {},
		issues: [],
		sites: files.slice(0, 60).map((from) => ({ from, to: target, line: 1 })),
	};
	await page.route("**/api/index", (route) => route.fulfill({ json: repo }));
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.getByText("All files", { exact: true }).click();
	await page.keyboard.press("Control+k");
	await page.getByRole("combobox").fill(target);
	await page.keyboard.press("Enter");
	await expect(page.getByLabel(target, { exact: true })).toBeInViewport();
	expect(await page.locator(".row").count()).toBeLessThan(200);
	await page.getByText("Focus neighbors").click();
	await expect(page.locator(".focusBar")).toContainText("44 hidden");
	await expect(page.locator("[data-edge]")).toHaveCount(16);
	await page.getByLabel("Filter importers").fill("item59.");
	await page.getByLabel("Reveal lib/item59.ts").click();
	await expect(page.locator("aside h2")).toHaveText("item59.ts");
	await expect(
		page.getByLabel("lib/item59.ts", { exact: true }),
	).toBeInViewport();
});
test("trace a nested Python package to its caller and return", async ({
	page,
}) => {
	const repo = await indexRepository("tests/fixtures/nested");
	await page.route("**/api/index", (route) => route.fulfill({ json: repo }));
	await page.route("**/api/source?*", async (route) => {
		const { sourceAt } = await import("../src/server/indexer");
		const { realpath } = await import("node:fs/promises");
		const q = new URL(route.request().url()).searchParams;
		const result = await sourceAt(
			await realpath("tests/fixtures/nested"),
			repo,
			q.get("path"),
			q.get("hash"),
		);
		await route.fulfill({ status: result.status, json: result });
	});
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.getByLabel("Expand src", { exact: true }).click();
	await page.getByLabel("src/billing", { exact: true }).click();
	const viewport = page.locator(".react-flow__viewport");
	const before = await viewport.evaluate((el) => el.style.transform);
	await page
		.locator(".relation summary")
		.filter({ hasText: "src/shop" })
		.click();
	await page.locator(".relation .jump").click();
	await expect(page.locator(".marked")).toContainText(
		"from billing.invoice import total",
	);
	await page.keyboard.press("Alt+ArrowLeft");
	await expect(page.locator("aside h2")).toHaveText("billing");
	await expect(page.locator(".drawer")).toHaveCount(0);
	await expect
		.poll(() => viewport.evaluate((el) => el.style.transform))
		.toBe(before);
});

test("package folds keep unrelated cards pinned and search reveals later columns", async ({
	page,
}) => {
	const files = [
		...Array.from({ length: 78 }, (_, i) => `a/sub/file${i}.py`),
		"b/b.py",
		"c/c.py",
		"d/d.py",
		"e/e.py",
		"f/f.py",
		"g/g.py",
		"h/h.py",
	];
	const repo = {
		name: "wide",
		files,
		analysis: {},
		issues: [],
		sites: [{ from: "a/sub/file77.py", to: "a/sub/file0.py", line: 1 }],
	};
	await page.setViewportSize({ width: 1600, height: 900 });
	await page.route("**/api/index", (r) => r.fulfill({ json: repo }));
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	const fold = (name: string) =>
		page.getByRole("button", { name, exact: true }).click();
	await fold("Expand a");
	const positions = () =>
		page
			.locator(".react-flow__node")
			.evaluateAll((nodes) =>
				nodes.map((n) => [
					n.getBoundingClientRect().x,
					n.getBoundingClientRect().y,
				]),
			);
	const before = await positions();
	await fold("Expand a/sub");
	await expect(page.locator(".row")).toHaveCount(87);
	const after = await positions();
	expect(after[0]).toEqual(before[0]);
	expect(after[1][0]).toBeGreaterThan(before[1][0]);
	expect(after[1][1]).toBe(before[1][1]);
	await fold("Collapse a/sub");
	await expect.poll(positions).toEqual(before);
	await page.keyboard.press("Control+k");
	await page.getByRole("combobox").fill("file77.py");
	await page.keyboard.press("Enter");
	await expect(page.locator(".row.selected")).toBeInViewport();
	const target = page.getByLabel("a/sub/file0.py", { exact: true });
	const edge = page.locator("[data-edge]");
	await expect(edge).toHaveCount(1);
	const point = await edge.evaluate((el) => {
		const path = el as SVGPathElement;
		const matrix = path.getScreenCTM();
		if (!matrix) throw Error("Missing viewport transform");
		return path.getPointAtLength(path.getTotalLength()).matrixTransform(matrix)
			.y;
	});
	const box = await target.boundingBox();
	expect(Math.abs(point - (box?.y ?? 0) - (box?.height ?? 0) / 2)).toBeLessThan(
		2,
	);
});

test("fit a large repository and zoom into a later file column", async ({
	page,
}) => {
	const files = Array.from({ length: 2600 }, (_, i) => `src/file${i}.ts`);
	const repo = { name: "large", files, analysis: {}, issues: [], sites: [] };
	await page.route("**/api/index", (r) => r.fulfill({ json: repo }));
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.getByRole("button", { name: "All files", exact: true }).click();
	await expect(page.locator(".overviewName")).toHaveText("src");
	const columns = page.locator(".overviewColumn");
	expect(await columns.count()).toBeGreaterThan(1);
	await expect(page.locator(".row")).toHaveCount(1);
	await columns.last().click();
	await expect(page.locator(".zoom")).toContainText("100%");
	await expect(columns).toHaveCount(0);
	await expect(page.locator(".row:not(.top)").first()).toBeAttached();
	expect(await page.locator(".row").count()).toBeLessThan(200);
});

test("package hues survive changed root order and focus", async ({ page }) => {
	const repo = {
		name: "colors",
		files: ["a/a.py", "lib/b.py", "src/c.py"],
		analysis: {},
		issues: [],
		sites: [{ from: "src/c.py", to: "lib/b.py", line: 1 }],
	};
	await page.route("**/api/index", (r) => r.fulfill({ json: repo }));
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	const card = (name: string) =>
		page
			.locator(".card")
			.filter({ has: page.getByLabel(name, { exact: true }) });
	const tone = (name: string) =>
		card(name).evaluate((el) => el.style.getPropertyValue("--tone"));
	const original = await tone("src");
	expect(original).toBeTruthy();
	expect(await tone("lib")).not.toBe(original);
	await page.getByLabel("src", { exact: true }).click();
	await page.getByText("Focus neighbors").click();
	await expect(page.locator(".card")).toHaveCount(2);
	expect(await tone("src")).toBe(original);
	repo.files.unshift("0/new.py");
	await page.reload();
	await page.getByText("Storefront demo", { exact: true }).click();
	await expect(page.locator(".card")).toHaveCount(4);
	expect(await tone("src")).toBe(original);
});
