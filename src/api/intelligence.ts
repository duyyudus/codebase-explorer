import { workspaceHeaders } from "./repository";
export async function intelligence<T>(
	body: object,
	signal: AbortSignal,
	progress?: (message: string) => void,
): Promise<T> {
	const res = await fetch("/api/explain", {
		method: "POST",
		signal,
		headers: {
			...workspaceHeaders(),
			"x-explorer": "explain",
			"content-type": "application/json",
		},
		body: JSON.stringify(body),
	});
	if (res.body && res.headers.get("content-type")?.includes("ndjson")) {
		const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
		let pending = "";
		try {
			while (true) {
				const { done, value } = await reader.read();
				if (done) throw Error("Generation interrupted. Try again.");
				pending += value;
				const lines = pending.split("\n");
				pending = lines.pop() ?? "";
				for (const line of lines) {
					if (!line) continue;
					const event = JSON.parse(line);
					if (event.message) throw Error(event.message);
					if (event.progress) progress?.(event.progress);
					if (event.result) return event.result;
				}
			}
		} finally {
			reader.releaseLock();
		}
	}
	const data = await res.json();
	if (!res.ok)
		throw Error(data.message || "Reopen the repository and try again.");
	return data;
}
