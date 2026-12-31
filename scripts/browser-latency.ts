import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "@playwright/test";

export async function browserLatency(
	url: string,
	file: string,
	source: string,
	target: string,
	extras: string[],
	stats: () => { reads: number; parsed: number; elapsed: number },
) {
	const browser = await chromium.launch({
		channel: process.env.BROWSER_CHANNEL,
	});
	try {
		const page = await browser.newPage({
			viewport: { width: 1440, height: 1000 },
		});
		page.setDefaultTimeout(30000);
		let scans = 0,
			requests = 0,
			indexAt = 0;
		page.on("request", (req) => {
			if (req.url().endsWith("/api/changes")) requests++;
			if (req.url().endsWith("/api/index")) {
				indexAt = performance.now();
				scans++;
			}
		});
		page.on("pageerror", (e) => console.error(e.message));
		await page.goto(url);
		await page.getByRole("button", { name: "Browse" }).waitFor();
		await page.locator(".pathEntry button:enabled").waitFor();
		await page.locator(".projectLink").first().click();
		await page.getByText("Live", { exact: true }).waitFor();
		await page.keyboard.press("Control+k");
		await page.getByRole("combobox").fill(target);
		await page.getByRole("option").first().waitFor();
		await page.keyboard.press("Enter");
		await page
			.locator("aside > code")
			.filter({ hasText: target })
			.first()
			.waitFor();
		const details = page
			.locator("aside details")
			.filter({
				has: page.locator("summary").filter({ hasText: "Definitions" }),
			})
			.first();
		await details.evaluate((el) => {
			(el as HTMLDetailsElement).open = true;
			el.scrollIntoView({ block: "start" });
		});
		const inputs = await Promise.all(
			extras.map(async (path) => ({
				path,
				text: await readFile(path, "utf8"),
			})),
		);
		for (const batch of inputs.length ? [[], inputs] : [[]]) {
			const count = batch.length + 1;
			const times: number[] = [],
				tails: number[] = [],
				dispatches: number[] = [],
				indexes: number[] = [];
			const initialScans = scans;
			console.log("files per save", count);
			// Space edits throughout the former one-second polling interval.
			for (const [i, delay] of [
				1500, 50, 550, 250, 850, 450, 150, 750, 350, 950, 650,
			].entries()) {
				await sleep(delay);
				const name = `explorer_probe_${count}_${i}`;
				const start = performance.now();
				for (const { path, text } of batch) {
					await writeFile(path, `${text}\n// ${name}\n`);
					await sleep(25);
				}
				const last = performance.now();
				await writeFile(file, `void ${name}() {}\n${source}`);
				await page.waitForFunction(
					(symbol) => {
						const button = Array.from(
							document.querySelectorAll("aside .jump"),
						).find((b) => b.textContent?.includes(`${symbol} `));
						if (!button?.getClientRects().length) return false;
						const rect = button.getBoundingClientRect();
						return button.contains(
							document.elementFromPoint(rect.left + 5, rect.top + 5),
						);
					},
					name,
					{ timeout: 15000 },
				);
				await page.evaluate(
					() =>
						new Promise<void>((done) =>
							requestAnimationFrame(() => requestAnimationFrame(() => done())),
						),
				);
				const end = performance.now();
				const total = Math.round(end - start);
				const tail = Math.round(end - last);
				const { reads, parsed, elapsed } = stats();
				assert(indexAt > start);
				console.log(
					i ? "edit" : "warmup",
					JSON.stringify({
						tail,
						total,
						dispatch: Math.round(indexAt - last),
						index: Math.round(elapsed),
						reads,
						parsed,
					}),
				);
				if (i) {
					times.push(total);
					tails.push(tail);
					dispatches.push(Math.round(indexAt - last));
					indexes.push(Math.round(elapsed));
				}
			}
			function median(values: number[]) {
				values.sort((a, b) => a - b);
				return (values[4] + values[5]) / 2;
			}
			await sleep(400);
			console.log({
				requests,
				scans: scans - initialScans,
				median: median(times),
				tail: median(tails),
				dispatch: median(dispatches),
				index: median(indexes),
				min: times[0],
				max: times.at(-1),
			});
		}
	} finally {
		await browser.close();
	}
}
