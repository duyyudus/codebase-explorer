import { chromium, expect, type Locator } from "@playwright/test";

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
try {
	const page = await browser.newPage({
		viewport: { width: 1440, height: 900 },
	});
	await page.goto(process.argv[2]);
	await page.getByText("yllama.cpp", { exact: true }).click();
	await page.locator(".row").first().waitFor();
	const panel = page.locator(".architecture");
	const button = (name: string) =>
		panel.getByRole("button", { name, exact: true });
	async function measure(action: Locator) {
		const label = await action.textContent();
		const ms = await action.evaluate(async (el) => {
			const start = performance.now();
			(el as HTMLElement).click();
			await new Promise(requestAnimationFrame);
			await new Promise(requestAnimationFrame);
			return Math.round(performance.now() - start);
		});
		console.log(label, ms);
	}
	async function select(path: string) {
		await page.keyboard.press("Control+k");
		await page
			.getByRole("combobox", { name: "Search paths and symbols" })
			.fill(path);
		await page.keyboard.press("Enter");
		await expect(page.locator("aside code").first()).toHaveText(path);
	}
	await measure(button("Cycles"));
	await expect(panel.getByRole("status")).toContainText(
		"8 cyclic groups · 56 members",
	);
	await measure(button("Packages"));
	await expect(panel.getByRole("status")).toContainText(
		"1 cyclic group · 4 members",
	);
	await panel.locator(".evidence").first().click();
	await expect(page.locator(".marked").first()).toBeVisible();
	await page.getByTitle("Close source").click();
	const from = "examples/simple/simple.cpp",
		to = "ggml/include/ggml.h";
	await select(from);
	await button("Trace path").click();
	await page.getByLabel("Dependency endpoint").fill(to);
	await measure(button(to));
	await expect(panel.locator(".endpoint")).toHaveText([
		from,
		"include/llama.h",
		to,
	]);
	await panel.locator(".endpoint").last().click();
	await measure(button("Impact"));
	await expect(panel.getByRole("status")).toContainText(
		"1419 potential dependents · 203 direct",
	);
	await page.getByLabel("Filter affected files").fill(from);
	await panel.locator(".affected").click();
	await expect(panel.locator(".endpoint")).toHaveText([
		from,
		"include/llama.h",
		to,
	]);
} finally {
	await browser.close();
}
