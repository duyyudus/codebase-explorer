import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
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
	await page.getByText("Storefront demo", { exact: true }).click();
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
	await page.getByText("Storefront demo", { exact: true }).click();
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

test("Welcome waits for a choice, browses real folders and starts a fresh map after Close", async ({
	page,
}) => {
	let scans = 0;
	page.on("request", (req) => {
		if (req.url().endsWith("/api/index")) scans++;
	});
	await page.goto("/local");
	const click = (name: string) =>
		page.getByRole("button", { name, exact: true }).click();
	const field = page.getByLabel("Project folder");
	await expect(field).toBeVisible();
	await field.fill("not-a-directory");
	await click("Open folder");
	await expect(page.getByRole("alert")).toBeVisible();
	await field.fill(resolve("tests/fixtures"));
	await click("Browse");
	await click("mixed");
	await expect(field).toHaveValue(resolve("tests/fixtures/mixed"));
	await click("Parent folder");
	await click("mixed");
	expect(scans).toBe(0);
	await click("Open folder");
	await expect(page.locator("aside h2")).toHaveText("mixed");
	await click("client");
	await click("Close codebase");
	await expect(field).toBeVisible();
	await expect(page.locator(".projectLink").first()).toContainText("mixed");
	await page.getByText("Storefront demo", { exact: true }).click();
	await expect(page.locator(".card")).toHaveCount(6);
	await expect(page.locator(".row.selected")).toHaveCount(0);
	await expect(page.getByTitle("Back", { exact: true })).toBeDisabled();
	expect(scans).toBe(2);
});
test("local folder access rejects cross-origin requests", async ({
	request,
}) => {
	const response = await request.post("/api/folders", {
		headers: { "x-explorer": "folders", origin: "https://example.org" },
		data: { path: resolve("tests/fixtures") },
	});
	expect(response.status()).toBe(403);
});

test("opening a second project leaves the first tab's source available", async ({
	page,
	context,
}) => {
	await page.goto("/");
	await page.getByText("Storefront demo", { exact: true }).click();
	await page.getByLabel("checkout/services/order.py", { exact: true }).click();
	const other = await context.newPage();
	await other.goto("/");
	await other
		.getByLabel("Project folder")
		.fill(resolve("tests/fixtures/mixed"));
	await other.getByRole("button", { name: "Open folder" }).click();
	await expect(other.locator("aside h2")).toHaveText("mixed");
	await page.getByRole("button", { name: "View source", exact: true }).click();
	await expect(page.locator(".lines")).toContainText("def submit");
});

test("live updates retain the camera and selection and catch up after pause", async ({
	page,
}) => {
	const root = await mkdtemp(resolve(tmpdir(), "explorer-live-"));
	try {
		const lib = resolve(root, "lib");
		await mkdir(lib);
		await writeFile(resolve(lib, "keep.py"), "def original(): pass");
		await page.goto("/local");
		await page.getByLabel("Project folder").fill(root);
		const click = (name: string) =>
			page.getByRole("button", { name, exact: true }).click();
		await click("Open folder");
		await click("Expand lib");
		await click("lib/keep.py");
		await click("Zoom in");
		const camera = () =>
			page
				.locator(".react-flow__viewport")
				.evaluate((el) => (el as HTMLElement).style.transform);
		const before = await camera();
		await writeFile(resolve(lib, "keep.py"), "def updated(): pass");
		await writeFile(resolve(lib, "new.py"), "import keep");
		await expect(page.locator("aside")).toContainText("updated", {
			timeout: 10000,
		});
		await expect(page.getByLabel("lib/new.py", { exact: true })).toBeVisible();
		await expect(page.locator(".row.selected")).toContainText("keep.py");
		expect(await camera()).toBe(before);
		await click("Live");
		await rm(resolve(lib, "keep.py"));
		await expect(page.getByRole("button", { name: "Paused" })).toBeVisible();
		await click("Paused");
		await expect(page.locator(".row.selected")).toHaveCount(0, {
			timeout: 10000,
		});
		await expect(page.getByLabel("lib/new.py", { exact: true })).toBeVisible();
	} finally {
		await page.close();
		await rm(root, { recursive: true, force: true });
	}
});

test("reconnect catches an edit missed while the revision stream was closed", async ({
	page,
}) => {
	const root = await mkdtemp(resolve(tmpdir(), "explorer-reconnect-"));
	try {
		const file = resolve(root, "example.py");
		await writeFile(file, "def before(): pass");
		let connections = 0;
		page.on("request", (req) => {
			if (req.url().endsWith("/api/changes")) connections++;
		});
		await page.route(
			"**/api/changes",
			(route) =>
				route.fulfill({
					contentType: "application/x-ndjson",
					body: '{"revision":1}\n',
				}),
			{ times: 1 },
		);
		await page.goto("/local");
		await page.getByLabel("Project folder").fill(root);
		await page.getByRole("button", { name: "Open folder" }).click();
		await expect(page.getByText("Offline", { exact: true })).toBeVisible();
		await writeFile(file, "def after_reconnect(): pass");
		await page.getByLabel("example.py", { exact: true }).click();
		await expect(page.locator("aside")).toContainText("after_reconnect");
		await expect(page.getByText("Live", { exact: true })).toBeVisible();
		await writeFile(file, "def second_edit(): pass");
		await expect(page.locator("aside")).toContainText("second_edit");
		expect(connections).toBe(2);
	} finally {
		await page.close();
		await rm(root, { recursive: true, force: true });
	}
});

test("a pushed edit during an in-flight refresh triggers one follow-up", async ({
	page,
}) => {
	const root = await mkdtemp(resolve(tmpdir(), "explorer-burst-"));
	try {
		const file = resolve(root, "example.py");
		await writeFile(file, "def first(): pass");
		let scans = 0;
		await page.route("**/api/index", async (route) => {
			scans++;
			if (scans !== 2) return route.continue();
			const response = await route.fetch();
			// Keep the old snapshot in transit beyond the watcher's debounce.
			await writeFile(file, "def third(): pass");
			await new Promise((done) => setTimeout(done, 650));
			await route.fulfill({ response });
		});
		await page.goto("/local");
		await page.getByLabel("Project folder").fill(root);
		await page.getByRole("button", { name: "Open folder" }).click();
		await page.getByLabel("example.py", { exact: true }).click();
		await expect(page.locator("aside")).toContainText("first");
		await writeFile(file, "def second(): pass");
		await expect(page.locator("aside")).toContainText("third");
		expect(scans).toBe(3);
	} finally {
		await page.close();
		await rm(root, { recursive: true, force: true });
	}
});

test("workflow catalog links a request to its component, handler and source", async ({
	page,
}) => {
	await page.goto("/local");
	await page
		.getByLabel("Project folder")
		.fill(resolve("tests/fixtures/workflows"));
	const click = (name: string) =>
		page.getByRole("button", { name, exact: true }).click();
	await click("Open folder");
	await click("Flow");
	await expect(page.locator(".workflowList button")).toHaveCount(2);
	let shares = 0;
	await page.route("**/api/explain", (route) => {
		const body = route.request().postDataJSON();
		if (body.action === "settings")
			return route.fulfill({
				json: { url: "http://localhost:8001/v1", model: "test" },
			});
		expect(body.action).toBe("curate");
		expect(body.catalogKey).toBeTruthy();
		expect(body.consent).toBe(true);
		expect(body.votes).toBe(shares ? 3 : 1);
		shares++;
		return route.fulfill({
			json: {
				count: 2,
				answers: body.votes,
				cached: false,
				purpose: "People exchange messages in rooms.",
				support: [0],
				combined: [
					{
						index: 0,
						capability: "Startup",
						title: "Start service",
						why: "Launch",
					},
				],
				picks: [
					{
						index: 1,
						capability: "Chat",
						title: "Post to room",
						why: "Send a message",
					},
				],
			},
		});
	});
	await page.getByText("Compare with AI").click();
	await expect(page.getByText("Share and rank workflows")).toBeVisible();
	expect(shares).toBe(0);
	await click("Share and rank workflows");
	await expect(
		page.getByText("People exchange messages in rooms."),
	).toBeVisible();
	await expect(page.getByText("Supporting workflows (1)")).toBeVisible();
	await expect(page.locator(".workflowList")).toContainText("Post to room");
	expect(shares).toBe(1);
	await click("Combined");
	await expect(page.locator(".workflowList")).toContainText("Start service");
	await expect(page.getByText("Supporting workflows (1)")).toHaveCount(0);
	await click("AI");
	await expect(page.locator(".workflowList")).toContainText("Post to room");
	await click("Static");
	expect(shares).toBe(1);
	await expect(page.locator(".purposePlan")).toHaveCount(0);
	await expect(page.locator(".workflowList button")).toHaveCount(2);
	await page.getByText("Compare with AI").click();
	await expect(page.locator(".curate")).toContainText("in one request");
	await page.getByLabel("Ask three times").check();
	await expect(page.locator(".curate")).toContainText(
		"in three identical requests",
	);
	await click("Share and rank workflows");
	await expect(page.locator(".purposePlan")).toContainText("3 answers merged");
	expect(shares).toBe(2);
	await click("Static");
	await page.getByLabel("Find workflows").fill("send");
	await page.locator(".workflowList button").click();
	await page.getByText("View HTTP client in Architecture").click();
	await expect(page.locator(".componentNode")).toContainText("HTTP client");
	await page.locator(".componentFocus").getByText("Send message →").click();
	await page
		.locator(".flowView .guideLink[aria-pressed]")
		.filter({ hasText: "POST /rooms/{room}" })
		.first()
		.click();
	await click("Explore function steps →");
	await expect(page.locator(".flowHead")).toContainText("send_message");
	await click("← Workflow overview");
	await page
		.locator(".flowView .guideLink")
		.filter({ hasText: "Open source" })
		.click();
	await expect(page.locator(".drawer")).toContainText("server.py");
});

test("related actions open the alternative handler and stay individually searchable", async ({
	page,
}) => {
	const root = await mkdtemp(resolve(tmpdir(), "action-pair-"));
	try {
		await writeFile(
			resolve(root, "api.py"),
			'@api.post("/assets/{id}/flag")\ndef mark_asset():\n    return True\n\n@api.delete("/assets/{id}/flag")\ndef clear_asset():\n    return False\n',
		);
		await page.goto("/local");
		await page.getByLabel("Project folder").fill(root);
		await page
			.getByRole("button", { name: "Open folder", exact: true })
			.click();
		await page.getByRole("button", { name: "Flow", exact: true }).click();
		const group = page.locator(".actionCard");
		await expect(group).toHaveCount(1);
		await group.getByText("Related actions (1)").click();
		await group.getByRole("button", { name: /Clear asset/i }).click();
		await expect(page.locator(".flowView .guidePair")).toContainText(
			"DELETE /assets/{id}/flag",
		);
		await page.getByRole("button", { name: "← All workflows" }).click();
		await page.getByLabel("Find workflows").fill("clear asset");
		await expect(page.locator(".workflowList button")).toHaveCount(1);
	} finally {
		await page.close();
		await rm(root, { force: true, recursive: true });
	}
});

test("Flow searches the mounted URL and opens the original handler", async ({
	page,
}) => {
	const root = await mkdtemp(resolve(tmpdir(), "resource-"));
	try {
		await writeFile(
			resolve(root, "app.py"),
			'from plots import api as branch\napp=FastAPI()\napp.include_router(branch, prefix="/v2")\n',
		);
		await writeFile(
			resolve(root, "plots.py"),
			'api=APIRouter(prefix="/plots")\n@api.get("/")\ndef all_plots():\n    return []\n@api.post("/")\ndef add_plot():\n    return True\n',
		);
		await page.goto("/local");
		await page.getByLabel("Project folder").fill(root);
		await page
			.getByRole("button", { name: "Open folder", exact: true })
			.click();
		await page.getByRole("button", { name: "Flow", exact: true }).click();
		await expect(page.locator(".actionCard .guideCaption").first()).toHaveText(
			"plots",
		);
		await page.getByLabel("Find workflows").fill("POST /v2/plots/");
		const result = page.locator(".workflowList button");
		await expect(result).toHaveCount(1);
		await result.click();
		await expect(page.locator(".flowView .guidePair")).toContainText(
			"plots.py",
		);
	} finally {
		await page.close();
		await rm(root, { force: true, recursive: true });
	}
});

test("model settings add, switch, edit and remove endpoints", async ({
	page,
}) => {
	await page.goto("/local");
	await page
		.getByLabel("Project folder")
		.fill(resolve("tests/fixtures/workflows"));
	await page.getByRole("button", { name: "Open folder", exact: true }).click();
	await page.getByRole("button", { name: "Flow", exact: true }).click();
	const panel = page.locator(".curate");
	const destination = panel.locator("code");
	await panel.locator("summary").first().click();
	await expect(destination).toHaveText("http://127.0.0.1:8001/v1");
	const open = () =>
		page.getByRole("button", { name: "AI model settings" }).click();
	const dialog = page.getByRole("dialog", { name: "AI model settings" });
	const click = (name: string) =>
		dialog.getByRole("button", { name, exact: true }).click();
	await open();
	await click("Add endpoint");
	await dialog.getByLabel("Name").fill("Hosted");
	await dialog.getByLabel("Endpoint URL").fill("https://models.example/v1");
	await dialog.getByLabel("Model ID").fill("vendor/model");
	await dialog.getByLabel("API key").fill("test-secret");
	await click("Save");
	await expect(dialog.getByRole("radio", { name: "Hosted" })).toBeChecked();
	// An open panel must show the new destination before anything is shared.
	await expect(destination).toHaveText("https://models.example/v1");
	await expect(panel.getByRole("combobox")).toHaveValue("vendor/model");
	await click("Make Hosted the default");
	await expect(dialog.getByText("Hosted · Default")).toBeVisible();
	// The default only affects benchmarks, not the selected destination.
	await dialog.getByRole("radio", { name: "Local" }).click();
	await expect(destination).toHaveText("http://127.0.0.1:8001/v1");

	await click("Close");
	const loaded = page.waitForResponse("**/api/explain");
	await open();
	expect(await (await loaded).text()).not.toContain("test-secret");
	await click("Edit Hosted");
	await expect(dialog.getByLabel("API key")).toHaveValue("");
	await dialog.getByLabel("Endpoint URL").fill("https://elsewhere.example/v1");
	await click("Save");
	await expect(dialog.getByRole("alert")).toContainText("new server");
	await dialog.getByLabel("Endpoint URL").fill("https://models.example/v2");
	await dialog.getByLabel("Name").fill("Renamed");
	await click("Save");
	// Editing an endpoint that is not in use keeps the current destination.
	await expect(dialog.getByRole("radio", { name: "Local" })).toBeChecked();
	await expect(destination).toHaveText("http://127.0.0.1:8001/v1");

	await expect(
		dialog.getByRole("button", { name: "Remove Local" }),
	).toBeDisabled();
	await expect(
		dialog.getByRole("button", { name: "Remove Renamed" }),
	).toBeDisabled();
	await click("Make Local the default");
	await click("Remove Renamed");
	await click("Keep Renamed");
	await click("Remove Renamed");
	await click("Confirm removing Renamed");
	await expect(dialog.getByRole("radio")).toHaveCount(1);
});

test("an unreachable model offers the settings and keeps static results", async ({
	page,
}) => {
	await page.goto("/local");
	await page
		.getByLabel("Project folder")
		.fill(resolve("tests/fixtures/workflows"));
	await page.getByRole("button", { name: "Open folder", exact: true }).click();
	await page.getByRole("button", { name: "Flow", exact: true }).click();
	const dialog = page.getByRole("dialog", { name: "AI model settings" });
	await page.getByRole("button", { name: "AI model settings" }).click();
	await dialog.getByRole("button", { name: "Edit Local" }).click();
	// Nothing listens on port 9, so the real server reports the failure.
	await dialog.getByLabel("Endpoint URL").fill("http://127.0.0.1:9/v1");
	await dialog.getByRole("button", { name: "Save" }).click();
	await dialog.getByRole("button", { name: "Close" }).click();
	const panel = page.locator(".curate");
	await panel.locator("summary").click();
	await panel.getByRole("button", { name: "Connect to model" }).click();
	await expect(panel.getByRole("alert")).toContainText(
		"No AI model is reachable at 127.0.0.1:9",
	);
	await expect(page.locator(".workflowList button")).toHaveCount(2);
	await panel.getByRole("button", { name: "Open AI model settings" }).click();
	await dialog.getByRole("button", { name: "Edit Local" }).click();
	await dialog.getByLabel("Endpoint URL").fill("http://127.0.0.1:8001/v1");
	await dialog.getByRole("button", { name: "Save" }).click();
	await expect(panel.getByRole("alert")).toHaveCount(0);
	await expect(panel.locator("code")).toHaveText("http://127.0.0.1:8001/v1");
});
