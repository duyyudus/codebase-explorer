import { expect, test } from "vitest";
import { extract } from "./extract";
import { link } from "./link";

test("visible prototypes link to bodies, ambiguous and unknown calls abstain", async () => {
	const files = await Promise.all([
		extract("x.cpp", "void run(){go(1); unbound.go(1); missing();}"),
		extract("a.h", "void go(int);"),
		extract("a.cpp", "void go(int x){}"),
	]);
	const deps = [{ from: "x.cpp", to: "a.h", line: 1 }];
	expect(link(files, deps).map((e) => e.confidence)).toEqual([
		"Probable",
		"Unresolved",
		"Unresolved",
	]);
	expect(
		link([...files, await extract("b.cpp", "void go(int x){}")], deps)[0]
			.confidence,
	).toBe("Ambiguous");
	expect(files[0].calls[0]).toMatchObject({ caller: 0, line: 1, column: 12 });
});
