// The stream carries only revision numbers. Snapshots use the existing index endpoint.
export async function* revisions(response: Response) {
	if (!response.ok || !response.body) throw Error("Watcher unavailable");
	const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
	let tail = "";
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) return;
			const lines = (tail + value).split("\n");
			tail = lines.pop() ?? "";
			for (const line of lines) {
				const { revision } = JSON.parse(line);
				if (!Number.isSafeInteger(revision)) throw Error("Invalid revision");
				yield revision as number;
			}
		}
	} finally {
		await reader.cancel().catch(() => {});
	}
}
