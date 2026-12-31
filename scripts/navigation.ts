import { chromium, expect } from "@playwright/test";

// Production CLI with the yllama.cpp suggestion.
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
try {
	const page = await browser.newPage({
		viewport: { width: 1440, height: 900 },
	});
	page.setDefaultTimeout(15000);
	await page.goto(process.argv[2]);
	await page.getByText("yllama.cpp", { exact: true }).click();
	await page.locator(".row").first().waitFor();
	const name = "llama_model_load_from_file";
	await page.keyboard.press("Control+k");
	await page.getByRole("combobox").fill(name);
	await page.keyboard.press("Enter");
	const button = page
		.locator(".marked")
		.getByRole("button", { name, exact: true });
	await button.waitFor();
	let start = performance.now();
	await button.evaluate((el) => (el as HTMLElement).click());
	await page
		.locator(".symbols > button")
		.filter({ hasText: "src/llama.cpp:460" })
		.waitFor();
	console.log("Definition choices ms", Math.round(performance.now() - start));
	start = performance.now();
	await page
		.getByText("Find references", { exact: true })
		.evaluate((el) => (el as HTMLElement).click());
	const status = page
		.locator(".symbols p")
		.filter({ hasText: "possible reference" });
	await status.waitFor();
	console.log(
		"References ms",
		Math.round(performance.now() - start),
		await status.textContent(),
	);
	const hit = page
		.locator(".symbols > button")
		.filter({ hasText: "examples/simple/simple.cpp:98" });
	start = performance.now();
	await hit.evaluate((el) => (el as HTMLElement).click());
	await expect(page.locator(".sourcebar b")).toHaveText(
		"examples/simple/simple.cpp",
	);
	await expect(page.locator(".marked")).toContainText(name);
	console.log("Open reference ms", Math.round(performance.now() - start));
	await button.click();
	await page
		.locator(".symbols > button")
		.filter({ hasText: "src/llama.cpp:460" })
		.click();
	await expect(page.locator(".sourcebar b")).toHaveText("src/llama.cpp");
	await expect(page.locator(".marked")).toContainText(name);
	console.log("Returned to definition");
} finally {
	await browser.close();
}
