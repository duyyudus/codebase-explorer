import type { ScanProgress, Snapshot } from "./index-model";
import { files, sites } from "./storefront";
export const sample = location.pathname !== "/local";
export async function loadRepository(
	update: (p: ScanProgress) => void,
): Promise<Snapshot> {
	if (sample) {
		return { name: "Storefront", sites, files, analysis: {}, issues: [] };
	}
	const refresh = sessionStorage.getItem("rescan") === "1";
	sessionStorage.removeItem("rescan");
	const response = await fetch("/api/index", {
		headers: {
			accept: "application/x-ndjson",
			"x-explorer": "index",
			"x-refresh": refresh ? "1" : "0",
		},
	});
	if (!response.ok)
		throw Error(
			"Could not index the repository. Check the server and directory permissions.",
		);
	if (
		!response.headers.get("content-type")?.includes("ndjson") ||
		!response.body
	)
		return response.json();
	const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
	const chunks: string[] = [];
	while (true) {
		const { done, value } = await reader.read();
		if (done) throw Error("The scan stopped before the map was ready.");
		const lines = value.split("\n");
		for (const part of lines.slice(0, -1)) {
			chunks.push(part);
			const message = JSON.parse(chunks.join(""));
			chunks.length = 0;
			if (message.error)
				throw Error("Check the local server and directory permissions.");
			if (message.snapshot) return message.snapshot;
			update(message);
		}
		chunks.push(lines[lines.length - 1]);
	}
}
