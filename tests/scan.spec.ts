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

test("refresh preserves camera and expansion and drops a deleted selection", async ({
	page,
}) => {
	let files = ["lib/keep.py", "lib/old.py"];
	let failed = false;
	await page.route("**/api/index", (r) =>
		failed
			? r.fulfill({ status: 500 })
			: r.fulfill({
					json: { name: "Live", files, analysis: {}, issues: [], sites: [] },
				}),
	);
	await page.goto("/local");
	const click = (name: string) =>
		page.getByRole("button", { name, exact: true }).click();
	await click("Expand lib");
	await click("lib/old.py");
	await click("Zoom in");
	const camera = () =>
		page
			.locator(".react-flow__viewport")
			.evaluate((el) => (el as HTMLElement).style.transform);
	const initial = await camera();
	files = [...files, "lib/new.py"];
	await click("Refresh index");
	await expect(page.getByLabel("lib/new.py", { exact: true })).toBeVisible();
	await expect(page.locator(".row.selected")).toContainText("old.py");
	expect(await camera()).toBe(initial);
	failed = true;
	await click("Refresh index");
	await expect(page.getByRole("alert")).toContainText("Refresh failed");
	await expect(page.locator(".row.selected")).toContainText("old.py");
	failed = false;
	files = ["lib/keep.py"];
	await click("Refresh index");
	await expect(page.locator(".row.selected")).toHaveCount(0);
	await expect(page.getByLabel("lib/keep.py", { exact: true })).toBeVisible();
});
