import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import type { NativePass } from "../analyzers/native";
import { indexRepository } from "../indexer";
import { HeaderRecovery } from "./header-recovery";

const header =
	"#define PAD " +
	"x".repeat(2 * 1024 * 1024) +
	"\nCUSTOM int f();\nstruct broken {";
const fake = (errors: number) => ({
	errors: Array<string>(errors).fill("error"),
	definitions: [],
	imports: [],
});
const annotations = new Set(["CUSTOM"]);
const path = "large.h";

test("only large .h files qualify and an owner without helpers completes independently", async () => {
	const pool = new HeaderRecovery(annotations);
	const calls: string[] = [];
	const owner = {
		async analyze(_: string, _path: string, pass: NativePass) {
			calls.push(pass.label);
			return fake(4);
		},
	};
	expect(pool.analyze(owner, header, "source.cpp")).toBeUndefined();
	expect(pool.analyze(owner, "small", path)).toBeUndefined();
	const result = pool.analyze(owner, header, path);
	expect(pool.analyze(owner, header, "another.h")).toBeUndefined();
	expect((await result)?.rawErrors).toBe(4);
	expect(calls).toEqual([
		"Original cpp",
		"Macro and attribute normalization",
		"C header grammar",
		"C header grammar and annotation normalization",
	]);
	expect(pool.claim(owner)).toBeUndefined();
});

test("failed helpers fall back exactly once and scoring follows serial order", async () => {
	const pool = new HeaderRecovery(annotations);
	const calls: string[] = [];
	const owner = {
		async analyze(_: string, _path: string, pass: NativePass) {
			calls.push(pass.label);
			if (pass.label === "Original cpp") return fake(4);
			if (pass.grammar === "cpp") {
				const failed = pool.claim({
					async analyze() {
						throw Error("disconnected");
					},
				});
				const fast = pool.claim({
					async analyze() {
						return fake(1);
					},
				});
				await Promise.all([failed, fast]);
				return fake(3);
			}
			return fake(1);
		},
	};
	const result = await pool.analyze(owner, header, path);
	expect(result?.recovery).toEqual(["C header grammar"]);
	expect(calls).toEqual([
		"Original cpp",
		"Macro and attribute normalization",
		"C header grammar",
	]);
});

test("early success drops unclaimed passes and releases the scheduler", async () => {
	const pool = new HeaderRecovery(annotations);
	let calls = 0;
	const owner = {
		async analyze() {
			return fake(calls++ === 0 ? 3 : 0);
		},
	};
	await pool.analyze(owner, header, path);
	expect(calls).toBe(2);
	expect(pool.claim(owner)).toBeUndefined();
	expect(await pool.analyze(owner, header, path)).toEqual(fake(0));
});

test("last header in the real parser pool matches serial analysis without a helper", async ({
	onTestFinished,
}) => {
	const root = await mkdtemp(join(tmpdir(), "header-recovery-"));
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	await writeFile(join(root, path), header);
	const options = { annotations: ["CUSTOM"] };
	const expected = await indexRepository(root, [], { ...options, workers: 1 });
	const actual = await indexRepository(root, [], { ...options, workers: 2 });
	expect(actual.analysis[path].rawErrors).toBeGreaterThan(0);
	expect(JSON.stringify(actual)).toBe(JSON.stringify(expected));
}, 15000);
