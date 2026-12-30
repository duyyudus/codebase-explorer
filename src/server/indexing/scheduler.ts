import { lstat } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { largeSourceBytes } from "../workers/header-recovery";
export function defaultWorkers(
	files: number,
	threads = availableParallelism(),
) {
	return files < 200 ? 1 : Math.max(1, Math.min(16, threads - 4));
}

// Prioritize outliers without starting every memory-heavy parse together.
// This is a scheduling hint only. readText still validates each file at open.
export async function dispatchOrder(
	root: string,
	queue: { path: string }[],
	workers: number,
) {
	const order = queue.map((_, i) => i);
	if (workers <= 1) return order;
	const large = new Uint8Array(queue.length);
	let cursor = 0;
	async function measure() {
		while (cursor < queue.length) {
			const i = cursor++;
			try {
				const info = await lstat(join(root, queue[i].path));
				if (info.size >= largeSourceBytes) large[i] = 1;
			} catch {
				/* The reader reports inaccessible paths. */
			}
		}
	}
	await Promise.all(Array.from({ length: workers }, measure));
	return order.sort((a, b) => large[b] - large[a]);
}
