import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";
export default defineConfig({
	testDir: "tests",
	use: {
		channel: process.env.BROWSER_CHANNEL,
		baseURL: "http://127.0.0.1:43127",
	},
	webServer: {
		env: {
			EXPLORER_CACHE: "off",
			// Keep tests away from the saved endpoint and key.
			EXPLORER_LLM_SETTINGS: join(
				tmpdir(),
				`explorer-e2e-${process.pid}`,
				"model.json",
			),
		},
		timeout: 15000,
		command: "npm run dev -- --host 127.0.0.1 --port 43127 --strictPort",
		url: "http://127.0.0.1:43127",
	},
});
