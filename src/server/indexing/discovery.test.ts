import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { indexRepository } from "../indexer";

test("watch filters reuse nested ignore rules for existing and new paths", async ({
	onTestFinished,
}) => {
	const root = await mkdtemp(join(tmpdir(), "watch-policy-"));
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	await mkdir(join(root, "lib"));
	await writeFile(join(root, ".gitignore"), "*.log\ncache/\n");
	await writeFile(join(root, "lib", ".gitignore"), "!keep.log\n*.tmp\n");
	let ignored: (path: string) => boolean = () => false;
	await indexRepository(root, [], {
		onIgnoreRules: (rules) => {
			ignored = rules;
		},
	});
	expect(ignored("lib/new/debug.log")).toBe(true);
	expect(ignored("lib/new/example.tmp")).toBe(true);
	expect(ignored("lib/keep.log")).toBe(false);
	expect(ignored("src/example.tmp")).toBe(false);
	expect(ignored("cache/entries.json")).toBe(true);
});
