import { chromium } from "@playwright/test";

// Pass a running explorer URL, a top-level path, and a searchable file.
const [, , url, group, file] = process.argv;
if (!url || !group || !file) throw Error("Expected URL, group and file");
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
try {
	const page = await browser.newPage({
		viewport: { width: 1440, height: 900 },
	});
	page.setDefaultTimeout(120000);
	page.on("pageerror", (error) => console.error(error.message));
	const start = performance.now();
	await page.goto(url);
	// Wait for the CLI suggestion before selecting the first shortcut.

	await page.locator(".pathEntry button:enabled").waitFor();
	await page.locator(".projectLink").first().click();
	await page.locator(".row").first().waitFor();
	console.log("Map ready ms", Math.round(performance.now() - start));
	async function measure(name: string, action: () => Promise<unknown>) {
		const t = performance.now();
		await action();
		const counts = await page.evaluate(async () => {
			for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
			return {
				rows: document.querySelectorAll(".row").length,
				edges: document.querySelectorAll("[data-edge]").length,
				dom: document.querySelectorAll("*").length,
			};
		});
		console.log(name, Math.round(performance.now() - t), counts);
	}
	const click = (name: string) =>
		page
			.getByRole("button", { name, exact: true })
			.evaluate((el) => (el as HTMLElement).click());
	await measure("Select group", () => click(group));
	await measure("All files", () => click("All files"));
	await measure("Search", async () => {
		await page.keyboard.press("Control+k");
		await page.getByRole("combobox").fill(file);
		await page.getByRole("option").first().waitFor();
	});
	await measure("Reveal", () => page.keyboard.press("Enter"));
	console.log("Selected", await page.locator("aside h2").textContent());
	await measure("Source", async () => {
		await click("View source");
		await page.locator(".marked").first().waitFor();
	});
	await measure("Back", () => page.keyboard.press("Alt+ArrowLeft"));
} finally {
	await browser.close();
}
