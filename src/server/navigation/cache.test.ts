import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { indexRepository } from "../indexer";
import { references } from "../references";
import { navigationCache } from "./cache";
import { reader } from "./query";

test("cache survives restart, reuses unchanged facts, and refreshes edited bindings", async () => {
	const base = await mkdtemp(join(tmpdir(), "bindings-"));
	const dir = `${base}-store`;
	let cache = navigationCache(base, true, dir);
	try {
		const file = "api.py",
			other = "client.py";
		await writeFile(join(base, file), "def work(): pass\n");
		await writeFile(
			join(base, other),
			"from api import work as run\nrun()\ndef test(run):\n run()\n",
		);
		const stop = () => false;
		const snapshot = await indexRepository(base);
		const read = vi.fn(reader(base, snapshot));
		const run = vi.fn(() =>
			references(
				base,
				snapshot,
				file,
				"work",
				8,
				stop,
				{ line: 1, column: 5 },
				cache.wrap(snapshot, read),
			),
		);
		const first = await cache.lookup(snapshot, "work", run, stop);
		expect(
			first.hits.some(
				(h) => h.path === other && h.line === 2 && h.confidence === "Resolved",
			),
		).toBe(true);
		expect(first.hits.some((h) => h.line === 4)).toBe(false);
		cache.close();
		cache = navigationCache(base, true, dir);
		await cache.lookup(snapshot, "work", run, stop);
		expect(run).toHaveBeenCalledTimes(1);
		await writeFile(join(base, other), "def run(): pass\nrun()\n");
		const next = await indexRepository(base, [], {
			previous: snapshot,
			changedPaths: new Set([other]),
		});
		const changed = vi.fn(reader(base, next));
		const wrapped = cache.wrap(next, changed);
		await wrapped(file);
		expect(changed).not.toHaveBeenCalled();
		await wrapped(other);
		expect(changed).toHaveBeenCalledTimes(1);
		const after = await cache.lookup(
			next,
			"work",
			() =>
				references(
					base,
					next,
					file,
					"work",
					8,
					stop,
					{ line: 1, column: 5 },
					wrapped,
				),
			stop,
		);
		expect(after.hits).toEqual([]);
	} finally {
		cache.close();
		await rm(base, { recursive: true, force: true });
		await rm(dir, { recursive: true, force: true });
	}
});
test("focused reads never populate the complete file cache", async () => {
	const root = await mkdtemp(join(tmpdir(), "focused-"));
	const cache = navigationCache(root, false);
	try {
		const path = "calls.cpp";
		await writeFile(
			join(root, path),
			"void charge(){} void submit(){ charge(); }",
		);
		const repo = await indexRepository(root);
		const read = vi.fn(reader(root, repo));
		const wrapped = cache.wrap(repo, read);
		const partial = await wrapped(path, undefined, "charge");
		expect(partial?.items.map((o) => o.name)).toEqual(["charge", "charge"]);
		const full = await wrapped(path);
		expect(full?.items.map((o) => o.name)).toContain("submit");
		expect(await wrapped(path, undefined, "submit")).toEqual(full);
		expect(read).toHaveBeenCalledTimes(2);
	} finally {
		cache.close();
		await rm(root, { recursive: true, force: true });
	}
});
