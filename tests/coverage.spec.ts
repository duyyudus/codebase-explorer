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
