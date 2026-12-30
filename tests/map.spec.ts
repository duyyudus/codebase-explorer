import { expect, test } from "@playwright/test";

test("hybrid exploration", async ({ page }) => {
	await page.goto("/");
	const click = (name: string) =>
		page.getByRole("button", { name, exact: true }).click({ timeout: 3500 });
	const wires = page.locator("[data-edge]");
	await expect(page.locator(".card")).toHaveCount(6);
	await expect(page.locator("aside .coverage")).toContainText("36 / 36");
	await expect(wires).toHaveCount(0);
	await click("checkout/services/order.py");
	await expect(wires).toHaveCount(8);
	await expect(page.locator("aside")).toContainText("function submit");
	await expect(page.locator("aside")).toContainText(
		"from payments.services.charge import charge",
	);
	await click("Collapse payments");
	await expect(page.locator('[data-edge="payments"]')).toHaveCount(1);
	await expect(page.locator("aside")).toContainText(
		"payments/services/charge.py",
	);
	await click("inventory/storage/items.py");
	await expect(
		page.locator('[data-edge="inventory/storage/queries.py"]'),
	).toHaveCount(2);
	const zoom = page.locator(".zoom");
	const initialZoom = await zoom.textContent();
	await click("Zoom out");
	await expect.poll(() => zoom.textContent()).not.toBe(initialZoom);
	const error = await wires.evaluateAll((paths) =>
		Math.max(
			...paths.map((el) => {
				const p = el as SVGPathElement;
				const transform = p.getScreenCTM();
				if (!transform) throw Error("Missing edge transform");
				const point = p
					.getPointAtLength(p.getTotalLength())
					.matrixTransform(transform);
				const name = p.getAttribute("marker-end")?.includes("incoming")
					? "inventory/storage/items.py"
					: p.getAttribute("data-edge");
				const target = document.querySelector(`button[aria-label="${name}"]`);
				if (!target) throw Error("Missing edge target");
				const rect = target.getBoundingClientRect();
				return Math.abs(point.y - rect.y - rect.height / 2);
			}),
		),
	);
	expect(error).toBeLessThan(2);
	await click("Collapse inventory");
	await expect(page.locator("aside h2")).toHaveText("inventory");
	await page.keyboard.press("Escape");
	await expect(wires).toHaveCount(0);
	for (const [name, count] of [
		["Packages", 6],
		["Folders", 18],
		["All files", 54],
	] as const) {
		await click(name);
		await expect(page.locator(".row")).toHaveCount(count);
	}
});
test("theme persists without losing selection", async ({ page }) => {
	await page.goto("/");
	await page.locator('[aria-label="checkout/services/order.py"]').click();
	await page.getByTitle("Switch to light mode").click();
	await expect(page.locator("aside h2")).toHaveText("order.py");
	await page.reload();
	await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
	await page.getByTitle("Switch to dark mode").click();
	await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
});
