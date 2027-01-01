import { defineConfig } from "@playwright/test";
export default defineConfig({
	testDir: "tests",
	use: {
		channel: process.env.BROWSER_CHANNEL,
		baseURL: "http://127.0.0.1:43127",
	},
	webServer: {
		env: { EXPLORER_CACHE: "off" },
		timeout: 15000,
		command: "npm run dev -- --host 127.0.0.1 --port 43127 --strictPort",
		url: "http://127.0.0.1:43127",
	},
});
