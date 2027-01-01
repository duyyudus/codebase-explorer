import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import type { Context } from "../../intelligence";
import { indexRepository } from "../indexer";
import { adaptive } from "./adaptive";
import { summarize } from "./hierarchy";
import { includeLoop, loopSample } from "./loops";

const site = (
	line: number,
	column: number,
	target: string,
	resolved = false,
) => ({ line, column, target, caller: 0, resolved });
test("select the multi-call loop over setup, retain exit and feedback without promoting probable calls", async () => {
	const sample = await loopSample(
		"driver.cpp",
		`int main(){
    feed(first);
    while(ready()) {
        poll();
    }
    for(int i=0;i<limit;){
        run(state);
        auto token = choose();
        if(end(token)){
            break;
        }
        feed(token);
        i += 1;
    }
}`,
		[
			site(2, 5, "feed", true),
			site(4, 9, "poll"),
			site(7, 9, "run"),
			site(8, 22, "choose"),
			site(9, 12, "end"),
			site(12, 9, "feed", true),
		],
	);
	expect(sample?.evidence.map((e) => e.line)).toEqual([6, 7, 8, 9, 10, 12, 13]);
	const ctx: Context = {
		subject: "driver",
		sampled: true,
		evidence: [
			{ path: "driver.cpp", line: 12, text: "feed", kind: "resolved call" },
		],
	};
	includeLoop(ctx, sample?.evidence ?? []);
	expect(
		ctx.evidence.filter((e) => e.kind === "resolved call").map((e) => e.line),
	).toEqual([12]);
	expect(ctx.evidence.find((e) => e.line === 7)?.kind).toBe("loop source");
});
test("ignore nested function bodies and single-target loops", async () => {
	const nested = await loopSample(
		"app.ts",
		`while(ok){
  read();
  items.map(() => process());
}`,
		[site(2, 3, "read"), site(3, 19, "process")],
	);
	expect(nested).toBeUndefined();
});
test("keep early returns for calls guarded inside the loop", async () => {
	const sample = await loopSample(
		"main.cpp",
		`int main(){
    while(ok){
        if (run()){
            return 1;
        }
        feed();
    }
}`,
		[site(3, 13, "run"), site(6, 9, "feed")],
	);
	expect(sample?.evidence.map((e) => e.line)).toEqual([2, 3, 4, 6]);
});
test("sample Python loop source in order", async () => {
	const sample = await loopSample(
		"main.py",
		`while ok:
    read()
    write()`,
		[site(2, 5, "read"), site(3, 5, "write")],
	);
	expect(sample?.evidence.map((e) => e.line)).toEqual([1, 2, 3]);
});
test("Standard reuses an existing resolved edge and carries its loop to the root", async () => {
	const root = await mkdtemp(join(tmpdir(), "loop-scope-"));
	const cache = await mkdtemp(join(tmpdir(), "loop-cache-"));
	try {
		await writeFile(
			join(root, "driver.cpp"),
			`static void feed(int n) {}
static int poll() {return 2;}
int main(){
    feed(0);
    for(int i=0;i<10;i++){
        int n=poll();
        feed(n);
    }
}`,
		);
		const repo = await indexRepository(root, [], { workers: 1 });
		const { tree, coverage } = await adaptive(
			root,
			repo,
			{ mode: "standard", path: "" },
			cache,
		);
		const calls: Context[] = [];
		await summarize(root, repo, tree, async (data) => {
			calls.push(data);
			return {
				summary: "Driver",
				citations: [data.evidence[0]],
				sampled: true,
			};
		});
		expect(calls).toHaveLength(4);
		expect(coverage.hops).toBe(1);
		expect(
			calls[0].evidence.find((e) => e.kind === "resolved call")?.line,
		).toBe(7);
		expect(calls.at(-1)?.evidence.map((e) => e.line)).toEqual(
			expect.arrayContaining([5, 6, 7]),
		);
	} finally {
		for (const dir of [root, cache])
			await rm(dir, { recursive: true, force: true });
	}
});
