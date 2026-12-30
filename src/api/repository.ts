import type { ScanProgress, Snapshot } from "../index-model";

export type Listing = {
	path: string;
	parent: string | null;
	children: { name: string; path: string }[];
};
export type Shortcuts = { home: string; suggested?: string };

export async function loadShortcuts(): Promise<Shortcuts> {
	const response = await fetch("/api/welcome", {
		headers: { "x-explorer": "welcome" },
	});
	if (!response.ok) throw Error("Local explorer unavailable");
	return response.json();
}
async function post<T>(action: "folders" | "open", body: object): Promise<T> {
	const response = await fetch(`/api/${action}`, {
		method: "POST",
		headers: { "content-type": "application/json", "x-explorer": action },
		body: JSON.stringify(body),
	});
	const data = await response.json();
	if (!response.ok) throw Error(data.message || "Could not access folder.");
	return data;
}
export function listFolders(path?: string) {
	return post<Listing>("folders", { path });
}

let workspace = "";
export function workspaceHeaders() {
	return { "x-workspace": workspace };
}
export async function chooseFolder(path?: string) {
	const { id } = await post<{ id: string }>(
		"open",
		path === undefined ? { demo: true } : { path },
	);
	workspace = id;
}
export async function loadRepository(
	update: (p: ScanProgress) => void,
	refresh = false,
): Promise<Snapshot> {
	const response = await fetch("/api/index", {
		headers: {
			...workspaceHeaders(),
			accept: "application/x-ndjson",
			"x-explorer": "index",
			"x-refresh": refresh ? "1" : "0",
		},
	});
	if (response.status === 410)
		throw Error("Session expired. Return to Welcome and reopen this folder.");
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
