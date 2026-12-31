import { expect, test } from "vitest";
import { codeOnly, identifier } from "./symbols";

test("ignore comments and quoted examples without moving identifiers", () => {
	for (const [path, input] of [
		["x.py", '"""doc\nexample"""\nrun() # run'],
		["x.ts", "/* example\n*/run('run') // run"],
		["x.cpp", 'run("run"); // run'],
	]) {
		const matches = [...codeOnly(input, path).matchAll(identifier)];
		expect(matches.map((m) => m[0])).toEqual(["run"]);
		expect(matches[0].index).toBe(input.indexOf("run"));
	}
});
