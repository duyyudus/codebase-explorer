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
	const viewport = page.locator(".react-flow__viewport");
	const transform = await viewport.getAttribute("style");
	const before = await positions();
	await fold("Expand a/sub");
	await expect(page.locator(".row")).toHaveCount(87);
	const after = await positions();
	expect(after[0]).toEqual(before[0]);
	const shift = after[1][0] - before[1][0];
	expect(shift).toBeGreaterThan(0);
	for (const [i, [x, y]] of before.entries()) {
		if (x <= before[0][0]) continue;
		expect(after[i][0] - x).toBeCloseTo(shift, 2);
		expect(after[i][1]).toBe(y);
	}
	expect(await viewport.getAttribute("style")).toBe(transform);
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

test("common keeps its header in place above a wide lower neighbor", async ({
	page,
}) => {
	const files = [
		"a.py",
		...Array.from({ length: 50 }, (_, i) => `common/file${i}.py`),
		...Array.from({ length: 10 }, (_, i) => `d${i}.py`),
		...Array.from({ length: 50 }, (_, i) => `wide/file${i}.py`),
	];
	await page.setViewportSize({ width: 1600, height: 900 });
	await page.route("**/api/index", (r) =>
		r.fulfill({
			json: { name: "wide", files, analysis: {}, issues: [], sites: [] },
		}),
	);
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	const fold = (name: string) =>
		page.getByRole("button", { name, exact: true }).click();
	await fold("Expand wide");
	const viewport = page.locator(".react-flow__viewport");
	const transform = await viewport.getAttribute("style");
	const stationary = page.getByRole("button", { name: "a.py", exact: true });
	const original = await stationary.boundingBox();
	const header = page.getByRole("button", {
		name: /^(Expand|Collapse) common$/,
	});
	const position = () =>
		header.evaluate((button) => {
			const { x, y } = button.getBoundingClientRect();
			return [Math.round(x), Math.round(y)];
		});
	const before = await position();
	await fold("Expand common");
	await expect(header).toHaveAttribute("aria-expanded", "true");
	await expect.poll(position).toEqual(before);
	expect(await viewport.getAttribute("style")).toBe(transform);
	expect(await stationary.boundingBox()).toEqual(original);
	await fold("Collapse common");
	await expect(header).toHaveAttribute("aria-expanded", "false");
	await expect.poll(position).toEqual(before);
	expect(await viewport.getAttribute("style")).toBe(transform);
});

test("app shifts the complete stack below it without changing the viewport", async ({
	page,
}) => {
	const files = [
		"app/CMakeLists.txt",
		"app/download.cpp",
		"app/llama.cpp",
		...Array.from({ length: 29 }, (_, i) => `file${i}`),
	];
	await page.setViewportSize({ width: 1600, height: 900 });
	await page.route("**/api/index", (route) =>
		route.fulfill({
			json: { name: "stack", files, analysis: {}, issues: [], sites: [] },
		}),
	);
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	const expand = page.getByRole("button", { name: "Expand app", exact: true });
	await expect(expand).toBeVisible();
	const positions = () =>
		page.locator(".react-flow__node").evaluateAll((nodes) =>
			nodes.map((node) => {
				const { x, y, height } = node.getBoundingClientRect();
				return { x, y, height };
			}),
		);
	const viewport = page.locator(".react-flow__viewport");
	const transform = await viewport.getAttribute("style");
	const before = await positions();
	await expand.click();
	await expect(
		page.getByRole("button", { name: "app/download.cpp", exact: true }),
	).toBeVisible();
	const after = await positions();
	const growth = after[0].height - before[0].height;
	expect(growth).toBeGreaterThan(0);
	let count = 0;
	for (const [i, original] of before.entries()) {
		const below = original.x === before[0].x && original.y > before[0].y;
		if (below) count++;
		expect(after[i].x).toBe(original.x);
		expect(after[i].y).toBeCloseTo(original.y + (below ? growth : 0), 2);
	}
	expect(count).toBeGreaterThan(2);
	expect(await viewport.getAttribute("style")).toBe(transform);
	await page.getByRole("button", { name: "Collapse app", exact: true }).click();
	await expect.poll(positions).toEqual(before);
});

test("closing packages out of order restores every node and the camera", async ({
	page,
}) => {
	const files = [
		...Array.from({ length: 50 }, (_, i) => `src/file${i}`),
		"app/a",
		"app/b",
		"app/c",
		"one",
		"two",
		"three",
		...Array.from({ length: 50 }, (_, i) => `common/file${i}`),
		...Array.from({ length: 14 }, (_, i) => `other${i}`),
	];
	await page.setViewportSize({ width: 1600, height: 900 });
	await page.route("**/api/index", (route) =>
		route.fulfill({
			json: { name: "order", files, analysis: {}, issues: [], sites: [] },
		}),
	);
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	const nodes = page.locator(".react-flow__node");
	await expect(nodes).toHaveCount(20);
	const positions = () =>
		nodes.evaluateAll((items) =>
			items.map((item) => [
				item.getAttribute("data-id"),
				(item as HTMLElement).style.transform,
			]),
		);
	const viewport = page.locator(".react-flow__viewport");
	const toggle = async (name: string) => {
		const button = page.getByRole("button", { name, exact: true });
		await button.click();
		await expect(button).toHaveCount(0);
	};
	await expect(
		page.getByRole("button", { name: "Expand src", exact: true }),
	).toBeVisible();
	const start = await positions();
	const camera = await viewport.getAttribute("style");
	await toggle("Expand common");
	const commonOnly = await positions();
	await toggle("Collapse common");
	await toggle("Expand src");
	await toggle("Expand common");
	await toggle("Expand app");
	await toggle("Collapse src");
	await toggle("Collapse app");
	await expect.poll(positions).toEqual(commonOnly);
	await toggle("Collapse common");
	await expect.poll(positions).toEqual(start);
	expect(await viewport.getAttribute("style")).toBe(camera);
});
test("navigate deep column continuations without changing selection or zoom", async ({
	page,
}) => {
	const parent = "ui/apps/chat/components/widgets";
	const files = Array.from({ length: 1000 }, (_, i) => `${parent}/item${i}.ts`);
	const repo = { name: "deep", files, analysis: {}, issues: [], sites: [] };
	await page.route("**/api/index", (r) => r.fulfill({ json: repo }));
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.locator(".row").first().waitFor();
	await page.keyboard.press("Control+k");
	await page.getByRole("combobox").fill("item999.ts");
	await page.keyboard.press("Enter");
	const bar = page.getByLabel("Package column navigation");
	await expect(bar).toContainText(parent);
	await expect(page.locator(".continuation").last()).toContainText(parent);
	const next = page.getByTitle("Next column"),
		previous = page.getByTitle("Previous column");
	await expect(next).toBeDisabled();
	await previous.click();
	await expect(next).toBeEnabled();
	await next.click();
	await expect(page.locator(".row.selected")).toBeInViewport();
	await page.getByTitle("Go to top of column").click();
	await expect(next).toBeDisabled();
	await page
		.getByRole("button", { name: `Center parent folder ${parent}` })
		.click();
	await expect(page.getByLabel(parent, { exact: true })).toBeInViewport();
	await expect(previous).toBeDisabled();
	await expect(page.locator(".zoom")).toContainText("100%");
	await expect(page.locator("aside h2")).toHaveText("item999.ts");
	await page
		.getByRole("button", { name: `Collapse ${parent}`, exact: true })
		.click();
	await expect(bar).toHaveCount(0);
});
test("selected column headers follow the package text color in both themes", async ({
	page,
}) => {
	const files = Array.from({ length: 54 }, (_, i) => `tests/file${i}.py`);
	await page.route("**/api/index", (r) =>
		r.fulfill({
			json: { name: "wide", files, analysis: {}, issues: [], sites: [] },
		}),
	);
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.getByLabel("Expand tests", { exact: true }).click();
	await page.getByLabel("tests", { exact: true }).click();
	const header = page.locator(".row.top.selected");
	for (const theme of ["dark", "light"]) {
		if (theme === "light")
			await page.getByTitle("Switch to light mode").click();
		const color = await header.evaluate((el) => getComputedStyle(el).color);
		await expect(header.locator(".continuation span")).toHaveCSS(
			"color",
			color,
		);
		await expect(header.locator(".continuation bdi")).toHaveCSS("color", color);
	}
});

test("AI explanations require explicit sharing and open source citations", async ({
	page,
}) => {
	let sent = 0;
	let release = () => {};
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	const actions: string[] = [];
	await page.route("**/api/explain", async (route) => {
		const b = route.request().postDataJSON();
		if (b.action === "settings")
			return route.fulfill({ json: { url: "http://localhost:8001/v1" } });
		if (b.action === "models")
			return route.fulfill({ json: { models: ["test-model"] } });
		if (["pause", "resume", "focus"].includes(b.action)) {
			actions.push(b.action);
			if (b.action === "resume") release();
			return route.fulfill({ json: { ok: true } });
		}
		expect(b.consent).toBe(true);
		expect(b.model).toBe("test-model");
		expect(b.selection.mode).toBe("standard");
		sent++;
		await gate;
		return route.fulfill({
			json: {
				coverage: {
					packages: ["checkout"],
					eligible: 8,
					files: 4,
					indexed: 40,
					anchors: 2,
					functions: 3,
					paths: 1,
					hops: 2,
				},
				summary: "The checkout coordinates orders.",
				sampled: true,
				citations: [
					{
						path: "checkout/services/returns.py",
						line: 1,
						kind: "source",
						text: "from payments.services.refund import refund",
					},
				],
			},
		});
	});
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.getByText("Explain with AI", { exact: true }).click();
	await page.getByRole("button", { name: "Connect to model" }).click();
	await expect(page.getByText("test-model", { exact: true })).toBeAttached();
	expect(sent).toBe(0);
	await page.locator(".explain").getByLabel("Depth").selectOption("standard");
	await page.getByRole("button", { name: "Share and explain" }).click();
	await page.getByRole("button", { name: "Pause", exact: true }).click();
	await page
		.getByRole("button", { name: "checkout", exact: true })
		.first()
		.click();
	await expect.poll(() => actions.includes("focus")).toBe(true);
	await page.getByRole("button", { name: "Resume", exact: true }).click();
	await expect.poll(() => actions.includes("resume")).toBe(true);
	expect(actions).toContain("pause");
	await expect(
		page.getByText("The checkout coordinates orders."),
	).toBeVisible();
	expect(sent).toBe(1);
	await expect(page.locator(".understanding")).toContainText("4 / 40");
	await page.locator(".explain button").filter({ hasText: "L1" }).click();
	await expect(page.locator(".drawer")).toBeVisible();
});

test("Architecture opens for an available summary, follows source and preserves component context", async ({
	page,
}) => {
	let outbound = 0;
	await page.route("**/api/explain", (route) => {
		outbound++;
		return route.abort();
	});
	await page.route("**/api/overview", (route) =>
		route.fulfill({
			json: {
				saved: {
					model: "local",
					summary: "A miniature checkout.",
					packages: [],
					citations: [
						{ path: "api/routes/orders.py", line: 8, label: "source" },
					],
				},
			},
		}),
	);
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	await expect(
		page.getByRole("button", { name: "Architecture", exact: true }),
	).toHaveAttribute("aria-pressed", "true");
	await expect(page.locator(".guideIntro")).toContainText(
		"A miniature checkout.",
	);
	await page.getByLabel("Filter components").fill("api/routes");
	await page.locator(".groupList button").first().click();
	await page
		.locator(".lane button")
		.filter({ hasText: "checkout/services" })
		.first()
		.click();
	await page
		.locator(".connectionRow button")
		.filter({ hasText: "submit" })
		.first()
		.click();
	await expect(page.locator(".drawer")).toBeVisible();
	await page.keyboard.press("Escape");
	await page.getByRole("button", { name: "Architecture", exact: true }).click();
	await expect(page.getByLabel("Filter components")).toHaveValue("api/routes");
	await page.locator(".guideRefs button").first().click();
	await expect(page.locator(".drawer")).toContainText("orders.py");
	expect(outbound).toBe(0);
});

test("Architecture hides Code nodes and preserves the map when returning", async ({
	page,
}) => {
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	const card = page.locator(".react-flow__node").first();
	await expect(card).toBeVisible();
	await page
		.getByRole("button", { name: "checkout/services/order.py", exact: true })
		.click();
	await expect(page.locator("[data-edge]")).toHaveCount(8);
	const camera = page.locator(".react-flow__viewport");
	const transform = await camera.evaluate((el) => el.style.transform);
	await page.getByRole("button", { name: "Architecture", exact: true }).click();
	await expect(page.locator(".guide")).toBeVisible();
	await expect(
		page.locator(
			".react-flow__node:visible, .card:visible, [data-edge]:visible",
		),
	).toHaveCount(0, { timeout: 1500 });
	await page.getByRole("button", { name: "Code", exact: true }).click();
	await expect(card).toBeVisible();
	await expect(page.locator("[data-edge]")).toHaveCount(8);
	await expect
		.poll(() => camera.evaluate((el) => el.style.transform))
		.toBe(transform);
});

test("Flow follows a call across packages and restores the caller", async ({
	page,
}) => {
	await page.goto("/local");
	await page.getByText("Storefront demo", { exact: true }).click();
	const click = (name: string) =>
		page.getByRole("button", { name, exact: true }).click();
	await click("Flow");
	await expect(page.locator(".react-flow__node:visible")).toHaveCount(0);
	await click("Choose function");
	await page.getByLabel("Find a function").fill("place_order");
	await page
		.locator(".flowStart section button")
		.filter({ hasText: "place_order" })
		.last()
		.click();
	const filter = page.getByLabel("Filter flow steps");
	await page.getByLabel("Step kind").selectOption("Linked calls");
	await filter.fill("submit");
	await page
		.locator(".flowList button")
		.filter({ hasText: "Call" })
		.first()
		.click();
	await expect(page.locator(".stepDetails")).toContainText(
		"Returned to caller",
	);
	await page.getByRole("button", { name: /Follow submit/ }).click();
	await expect(page.locator(".flowHead")).toContainText(
		"checkout/services/order.py",
	);
	await click("Caller");
	await expect(filter).toHaveValue("submit");
	await expect(page.getByLabel("Step kind")).toHaveValue("Linked calls");
	await page.getByRole("button", { name: "Step source · L8" }).click();
	await expect(page.locator(".drawer")).toContainText("orders.py");
	await page.keyboard.press("Escape");
	await click("Flow");
	let shares = 0;
	await page.route("**/api/explain", (route) => {
		const b = route.request().postDataJSON();
		if (b.action === "settings")
			return route.fulfill({
				json: { url: "http://127.0.0.1:8001/v1", model: "test" },
			});
		expect(b.consent).toBe(true);
		expect(b.selection.path).toBe("api/routes/orders.py");
		expect(Number.isInteger(b.step)).toBe(true);
		shares++;
		return route.fulfill({
			json: {
				summary: "Passes order data to checkout.",
				citations: [{ path: "checkout/services/order.py", line: 9 }],
			},
		});
	});
	await page.getByText("Explain step with AI", { exact: true }).click();
	await expect(page.getByText("Share and explain step")).toBeVisible();
	expect(shares).toBe(0);
	await click("Share and explain step");
	await expect(page.locator(".stepDetails")).toContainText("Passes order data");
	expect(shares).toBe(1);
	await page.locator(".stepDetails .explain .flowSources button").click();
	await expect(page.locator(".drawer")).toContainText("order.py");
	await page.keyboard.press("Escape");
	await click("Flow");
	await expect(page.locator(".stepDetails")).toContainText(
		"Returned to caller",
	);
});
