import { expect, test } from "@playwright/test";

test("hybrid exploration", async ({ page }) => {
	await page.goto("/");
	await page.getByText("Storefront demo", { exact: true }).click();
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
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.locator('[aria-label="checkout/services/order.py"]').click();
	await page.getByTitle("Switch to light mode").click();
	await expect(page.locator("aside h2")).toHaveText("order.py");
	await page.reload();
	await page.getByText("Storefront demo", { exact: true }).click();
	await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
	await page.getByTitle("Switch to dark mode").click();
	await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
});

test("search and history restore the map and source", async ({ page }) => {
	await page.goto("/");
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.getByRole("button", { name: "Packages", exact: true }).click();
	await expect(page.locator(".row")).toHaveCount(6);
	const viewport = page.locator(".react-flow__viewport");
	const before = await viewport.evaluate((el) => el.style.transform);
	await page.keyboard.press("Control+k");
	await page.getByRole("combobox").fill("submit");
	await page.keyboard.press("Enter");
	await expect(page.locator(".marked")).toContainText("def submit");
	await expect(page.locator("aside h2")).toHaveText("order.py");
	await page.keyboard.press("Control+k");
	await page.keyboard.press("Escape");
	await expect(page.locator("dialog")).toHaveCount(0);
	await expect(page.locator(".drawer")).toBeVisible();
	await page.keyboard.press("Alt+ArrowLeft");
	await expect(page.locator(".row")).toHaveCount(6);
	await expect
		.poll(() => viewport.evaluate((el) => el.style.transform))
		.toBe(before);
	await page.getByTitle("Forward", { exact: true }).click();
	await expect(page.locator(".marked")).toContainText("def submit");
	await page.keyboard.press("Escape");
	await expect(page.locator(".drawer")).toHaveCount(0);
	await page.getByLabel("Go to checkout/services", { exact: true }).click();
	await expect(page.locator("aside h2")).toHaveText("services");
});
test("trace a dependency into its importer", async ({ page }) => {
	await page.goto("/");
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.getByLabel("payments", { exact: true }).click();
	const rel = page
		.locator(".relation")
		.filter({ hasText: "from payments.services.charge import charge" })
		.first();
	await rel.locator("summary").click();
	await rel
		.locator(".jump")
		.filter({ hasText: "checkout/services/order.py" })
		.first()
		.click();
	await expect(page.locator(".marked")).toHaveText(
		"3from payments.services.charge import charge",
	);
	await page.getByTitle("Close source").click();
	await expect(page.locator("aside h2")).toHaveText("payments");
	await rel.locator("summary").focus();
	await page.keyboard.press("Tab");
	await page.keyboard.press("Enter");
	await expect(page.locator(".marked")).toBeVisible();
	await page.keyboard.press("Escape");
	await page.getByLabel("Search paths and symbols").click();
	await page.getByRole("combobox").fill("order.py");
	await page.getByRole("option").first().click();
	await page
		.locator("aside .jump")
		.filter({ hasText: "function submit" })
		.click();
	await expect(page.locator(".marked")).toContainText("def submit");
});

test("filter groups and focus direct neighbors without losing context", async ({
	page,
}) => {
	await page.goto("/");
	await page.getByText("Storefront demo", { exact: true }).click();
	await expect(page.locator(".card")).toHaveCount(6);
	const count = await page.locator(".row").count();
	await page.getByRole("searchbox").fill("checkout");
	await expect(page.locator(".bar")).toHaveCount(1);
	await page.locator(".bar").click();
	await expect(page.locator("aside h2")).toHaveText("checkout");
	const before = await page.locator("[data-edge]").count();
	await page.getByRole("button", { name: "Focus neighbors" }).click();
	await expect(page.locator(".focusBar")).toContainText("0 hidden");
	await expect(page.locator("[data-edge]")).toHaveCount(before);
	expect(await page.locator(".row").count()).toBeLessThan(count);
	await page.getByRole("button", { name: "Exit focus" }).click();
	await expect(page.locator(".row")).toHaveCount(count);
	await page.keyboard.press("Alt+ArrowLeft");
	await expect(page.getByRole("button", { name: "Exit focus" })).toBeVisible();
});
test("jump from a call to its definition and back", async ({ page }) => {
	let requests = 0;
	page.on("request", (r) => {
		if (r.url().includes("/api/syntax?")) requests++;
	});
	await page.goto("/");
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.locator(".row").first().waitFor();
	await page.keyboard.press("Control+k");
	await page.getByRole("combobox").fill("submit");
	await page.keyboard.press("Enter");
	await page.locator('[data-engine="tree"]').waitFor();
	await page
		.getByTitle("Go to definition of charge", { exact: true })
		.last()
		.click();
	await expect(page.locator(".symbols")).toContainText(
		"Resolved · Import binding",
	);
	await page
		.locator(".symbols button")
		.filter({ hasText: "charge.py:" })
		.click();
	await expect(page.locator(".marked")).toContainText("def charge");
	await page.locator('[data-engine="tree"]').waitFor();
	await expect(page.locator(".marked .keyword")).toHaveText("def");
	await expect(page.locator(".lines .string").first()).toHaveText('"charge"');
	await page.locator(".marked .symbol").filter({ hasText: "charge" }).click();
	await page.getByRole("button", { name: "Find references" }).click();
	await page
		.getByText("checkout/services/order.py:13", { exact: true })
		.click();
	await expect(page.locator(".marked")).toContainText(
		"charge(order_id, total)",
	);
	await page.keyboard.press("Alt+ArrowLeft");
	await expect(page.locator(".marked")).toContainText("def charge");
	await page.locator('[data-engine="tree"]').waitFor();
	expect(requests).toBe(2);
	await page.keyboard.press("Alt+ArrowLeft");
	await expect(page.locator(".marked")).toContainText("def submit");
});
test("source and navigation remain usable when highlighting fails", async ({
	page,
}) => {
	await page.route("**/api/syntax?*", (route) =>
		route.fulfill({ status: 503 }),
	);
	await page.goto("/");
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.locator(".row").first().waitFor();
	await page.keyboard.press("Control+k");
	await page.getByRole("combobox").fill("submit");
	const failed = page.waitForResponse(
		(r) => r.url().includes("/api/syntax?") && r.status() === 503,
	);
	await page.keyboard.press("Enter");
	await failed;
	await expect(page.locator('[data-engine="lexical"] .marked')).toContainText(
		"def submit",
	);
	await page
		.getByTitle("Go to definition of charge", { exact: true })
		.last()
		.click();
	await expect(page.locator(".symbols")).toContainText("charge.py");
});
test("trace a two-hop import and open source evidence", async ({ page }) => {
	await page.goto("/");
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.getByLabel("checkout", { exact: true }).click();
	await page.getByRole("button", { name: "Trace path" }).click();
	const target = page.getByLabel("Dependency endpoint");
	await target.fill("payments/gateways/client.py");
	await target.press("Enter");
	await expect(page.locator(".chain .endpoint")).toHaveCount(3);
	await page.locator(".chain .evidence").last().click();
	await expect(page.locator(".marked")).toContainText("import authorize");
	await page.getByTitle("Close source").click();
	await page.getByText("Reverse direction").click();
	await expect(page.locator(".architecture")).toContainText("No directed path");
});
test("inspect indirect impact through a package", async ({ page }) => {
	await page.goto("/");
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.locator(".row").first().waitFor();
	await page.keyboard.press("Control+k");
	await page.getByRole("combobox").fill("payments/gateways/client.py");
	await page.keyboard.press("Enter");
	await page.getByRole("button", { name: "Impact", exact: true }).click();
	await page.getByRole("button", { name: "Indirect", exact: true }).click();
	await page
		.getByLabel("Filter affected files")
		.fill("checkout/services/order.py");
	await page.locator(".affected").click();
	await expect(page.locator(".chain .endpoint")).toHaveCount(3);
	await expect(page.locator(".chain")).toContainText(
		"payments/services/charge.py",
	);
});
test("distinguish file cycles from top-level package loops", async ({
	page,
}) => {
	const files = ["a/one.ts", "a/two.ts", "b/one.ts", "b/two.ts"];
	const sites = [
		[0, 1],
		[1, 0],
		[0, 2],
		[3, 1],
	].map(([i, j]) => ({ from: files[i], to: files[j], line: 1 }));
	await page.route("**/api/index", (route) =>
		route.fulfill({
			json: { files, sites, analysis: {}, issues: [], name: "loops" },
		}),
	);
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.getByRole("button", { name: "Cycles", exact: true }).click();
	await expect(page.locator(".loop .endpoint")).toHaveText([
		"a/one.ts",
		"a/two.ts",
		"a/one.ts",
	]);
	await page.getByLabel("Show a loop through").selectOption("a/two.ts");
	await expect(page.locator(".loop .endpoint").first()).toHaveText("a/two.ts");
	await page
		.locator(".architecture")
		.getByRole("button", { name: "Packages" })
		.click();
	await expect(page.locator(".loop .endpoint")).toHaveText(["a", "b", "a"]);
	await expect(page.locator(".loop .evidence").last()).toContainText(
		"b/two.ts",
	);
});
test("inspector keeps tool descriptions readable and groups secondary details", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto("/");
	await page.getByText("Storefront demo", { exact: true }).click();
	const panel = page.getByRole("complementary", { name: "Inspector" });
	await expect(panel).toBeVisible();
	expect(await panel.evaluate((el) => el.clientWidth)).toBeGreaterThan(380);
	await page.getByLabel("checkout/services/order.py", { exact: true }).click();
	await expect(
		panel.getByRole("button", { name: "Impact", exact: true }),
	).toHaveAccessibleDescription("What could a change affect?");
	const details = panel.locator(".diagnostics");
	await expect(details).toHaveJSProperty("open", false);
	await details.locator(":scope > summary").click();
	await expect(details.getByText("Dependency resolution")).toBeVisible();
	await expect(panel.getByText("Source code", { exact: true })).toBeVisible();
	for (const width of [1280, 820, 390]) {
		await page.setViewportSize({ width, height: 860 });
		await expect
			.poll(() => panel.evaluate((el) => el.scrollWidth - el.clientWidth))
			.toBe(0);
	}
});
