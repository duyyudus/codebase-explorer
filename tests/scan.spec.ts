import { expect, test } from "@playwright/test";

test("a failed scan offers a retry that refreshes the index", async ({
	page,
}) => {
	let attempts = 0;
	await page.route("**/api/index", async (route) => {
		const headers = route.request().headers();
		expect(headers.accept).toBe("application/x-ndjson");
		attempts++;
		if (attempts === 1)
			return route.fulfill({
				contentType: "application/x-ndjson",
				body: `{"error":true}${String.fromCharCode(10)}`,
			});
		expect(headers["x-refresh"]).toBe("1");
		const snapshot = {
			name: "Demo project",
			files: ["README.md"],
			analysis: {},
			issues: [],
			sites: [],
		};
		return route.fulfill({
			contentType: "application/x-ndjson",
			body: JSON.stringify({ snapshot }) + String.fromCharCode(10),
		});
	});
	await page.goto("/local");
	await expect(page.getByRole("alert")).toContainText("Scan interrupted");
	await page.getByRole("button", { name: "Retry scan" }).click();
	await expect(page.locator("aside h2")).toHaveText("Demo project");
	await page.getByText("Refresh index").click();
	await expect(page.locator("aside h2")).toHaveText("Demo project");
	expect(attempts).toBe(3);
});
