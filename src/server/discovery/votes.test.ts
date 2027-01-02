import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Client } from "../intelligence/client";
import { curate } from "./curate";
import { mergePlans } from "./votes";

const workflows = Array.from({ length: 12 }, (_, i) => ({
	title: `Task ${i}`,
	reason: "entry",
	steps: [],
	entry: { label: "handler", path: "router.py", line: i + 1 },
}));
const plan = (purpose: string, order: number[], support: number[] = []) => ({
	purpose,
	support,
	picks: order.map((index) => ({
		index,
		title: `Task ${index}`,
		capability: "Workflow",
		why: purpose,
	})),
});

test("agreement outranks one-off picks and keeps one coherent purpose", () => {
	const merged = mergePlans(
		[
			plan("odd", [8, 9, 10, 11, 3], [0]),
			plan("first", [0, 1, 2, 3, 4, 5, 6, 7], [9, 8]),
			plan("second", [1, 0, 2, 3, 4, 5, 6, 7], [10]),
		],
		workflows,
	);
	expect(merged.picks.map((p) => p.index)).toEqual([3, 0, 1, 2, 4, 5, 6, 7]);
	expect(merged.purpose).toBe("first");
	expect(merged.support).toEqual([9, 8]);
	const single = plan("only", [3, 1]);
	expect(mergePlans([single], workflows)).toBe(single);
});

let directory: string;
beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), "explorer-votes-"));
	vi.stubEnv("EXPLORER_CACHE_DIR", directory);
	vi.stubEnv("EXPLORER_CACHE", "on");
});
afterEach(() => {
	vi.unstubAllEnvs();
	rmSync(directory, { recursive: true, force: true });
});
const guide = {
	entries: [],
	reading: [],
	components: [],
	links: [],
	workflows,
};
const answer = (keys: number[]) =>
	JSON.stringify({
		purpose: "Manage tasks",
		support: [],
		picks: keys.map((key) => ({ key: String(key), why: "Core" })),
	});
const run = (complete: Client["complete"], votes?: number) =>
	curate(
		import.meta.dirname,
		guide,
		{ models: async () => [], complete },
		"http://localhost/v1",
		"test",
		new AbortController().signal,
		{ votes },
	);

test("one request by default, and voting reuses it from the cache", async () => {
	const complete = vi
		.fn<Client["complete"]>()
		.mockResolvedValueOnce(answer([1, 2, 3, 4, 5]))
		.mockResolvedValueOnce(answer([2, 1, 3, 4, 5]))
		.mockResolvedValueOnce(answer([2, 3, 1, 4, 6]));
	expect(await run(complete)).toMatchObject({ answers: 1, cached: false });
	expect(complete).toHaveBeenCalledTimes(1);
	const voted = await run(complete, 3);
	expect(complete).toHaveBeenCalledTimes(3);
	expect(voted).toMatchObject({ answers: 3, identical: false, cached: false });
	expect(voted.picks[0].title).toBe("Task 1");
	expect(await run(complete, 3)).toMatchObject({ answers: 3, cached: true });
	expect(complete).toHaveBeenCalledTimes(3);
});
test("uses the valid answers and fails only when none are", async () => {
	const partial = vi
		.fn<Client["complete"]>()
		.mockResolvedValueOnce("not json")
		.mockResolvedValue(answer([1, 2, 3, 4, 5]));
	const result = await run(partial, 3);
	expect(result).toMatchObject({ answers: 2, identical: true });
	rmSync(directory, { recursive: true, force: true });
	await expect(
		run(vi.fn<Client["complete"]>().mockRejectedValue(new Error("down")), 3),
	).rejects.toThrow("down");
});
