import { useEffect, useState } from "react";
import { workspaceHeaders } from "../../api/repository";
import { type SyntaxLines, syntaxLimit } from "../../syntax";

// Hold only token coordinates. A source read still verifies workspace and hash on every open.
const cache = new Map<string, SyntaxLines>();
function remember(key: string, lines: SyntaxLines) {
	cache.delete(key);
	cache.set(key, lines);
	let size = 0;
	for (const [id, entry] of [...cache].reverse()) {
		size += entry.length;
		for (const row of entry) size += row?.length ?? 0;
		if (size > 100000) cache.delete(id);
	}
	while (cache.size > 8) cache.delete(cache.keys().next().value ?? "");
}

export function useSyntax(path: string, hash: string, length: number) {
	const key = `${path}@${hash}`;
	const [lines, set] = useState(() => cache.get(key));
	useEffect(() => {
		if (!hash || length > syntaxLimit) return;
		const cached = cache.get(key);
		if (cached) {
			remember(key, cached);
			set(cached);
			return;
		}
		const controller = new AbortController();
		fetch(`/api/syntax?${new URLSearchParams({ path, hash })}`, {
			headers: { ...workspaceHeaders(), "x-explorer": "syntax" },
			signal: controller.signal,
		})
			.then(async (r) => {
				if (r.status !== 200) return;
				const data = await r.json();
				if (!controller.signal.aborted && Array.isArray(data.tokens)) {
					remember(key, data.tokens);
					set(data.tokens);
				}
			})
			.catch(() => {
				/* The lexical renderer stays active. */
			});
		return () => controller.abort();
	}, [key, path, hash, length]);
	return lines;
}
