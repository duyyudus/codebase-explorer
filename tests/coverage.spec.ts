import { expect, test } from "@playwright/test";
import { indexRepository } from "../src/server/indexer";

test("mixed repository exposes folder and file coverage with local links", async ({
	page,
}) => {
	const repo = await indexRepository("tests/fixtures/mixed");
	await page.route("**/api/index", (route) => route.fulfill({ json: repo }));
	await page.goto("/local");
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
