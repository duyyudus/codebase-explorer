import { resolve } from "node:path";
import serveStatic from "@fastify/static";
import { chromium, expect } from "@playwright/test";
import fastify from "fastify";
import { registerRoutes } from "../src/server/routes";

const server = fastify();
await server.register(serveStatic, { root: resolve("dist") });
registerRoutes(
	server,
	resolve(process.argv[2]),
	[],
	{},
	resolve("tests/fixtures/storefront"),
);
const url = await server.listen({ host: "127.0.0.1", port: 0 });
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
try {
	const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
	const cdp = await p.context().newCDPSession(p);
	await p.goto(url);
	await p.locator(".pathEntry button:enabled").waitFor();
	await p.locator(".projectLink").first().click();
	await p.locator(".row").first().waitFor();
	const mib = (bytes: number) => Math.round(bytes / 104857.6) / 10;
	async function memory() {
		await cdp.send("HeapProfiler.collectGarbage");
		global.gc?.();
		const { usedSize } = await cdp.send("Runtime.getHeapUsage");
		return { rss: mib(process.memoryUsage.rss()), heap: mib(usedSize) };
	}
	for (const file of [
		"include/llama.h",
		"src/llama.cpp",
		"src/llama-model.cpp",
	]) {
		await p.keyboard.press("Control+k");
		await p.getByRole("combobox").fill(file);
		await p.keyboard.press("Enter");
		await expect(p.locator("aside h2")).toHaveText(
			file.split("/").at(-1) ?? "",
		);
		const open = p.getByRole("button", { name: "View source", exact: true });
		await open.waitFor();
		const before = await memory();
		let peak = process.memoryUsage.rss();
		const timer = setInterval(() => {
			peak = Math.max(peak, process.memoryUsage.rss());
		}, 10);
		const times = [];
		try {
			for (let i = 0; i < 6; i++) {
				const t = await open.evaluate((el) => {
					const start = performance.now();
					(el as HTMLElement).click();
					return start;
				});
				const marked = p.locator(".marked").first();
				await marked.waitFor();
				const painted = () =>
					p.evaluate(async () => {
						await new Promise(requestAnimationFrame);
						await new Promise(requestAnimationFrame);
						return performance.now();
					});
				const [first, tree] = await Promise.all([
					painted(),
					process.argv.includes("--tree")
						? p
								.waitForFunction(
									() => document.querySelector('[data-engine="tree"]') !== null,
									undefined,
									{ timeout: 5000 },
								)
								.then(painted)
						: undefined,
				]);
				const ready = tree ?? first;
				times.push([Math.round(first - t), Math.round(ready - t)]);
				if (i < 5) {
					await p.getByTitle("Close source").click();
					await marked.waitFor({ state: "detached" });
				}
			}
		} finally {
			clearInterval(timer);
		}
		console.log(
			JSON.stringify({
				file,
				before,
				after: await memory(),
				peak: mib(peak),
				times,
			}),
		);
		await p.getByTitle("Close source").click();
	}
} finally {
	await browser.close();
	await server.close();
}
