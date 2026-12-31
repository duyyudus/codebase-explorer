import { expect, test } from "vitest";
import { extract } from "./extract";

test("signatures exclude bodies and distinguish declarations", async () => {
	const c = await extract(
		"a.cpp",
		"struct Foo { int go(int); }; int Foo::go(int x) {return x;} int main(){}",
	);
	expect(c.symbols.map((s) => s.kind)).toEqual([
		"type",
		"prototype",
		"method",
		"function",
	]);
	expect(c.symbols[2]).toMatchObject({
		owner: "Foo",
		signature: "int Foo::go(int x)",
		arity: 1,
	});
	expect(c.entries).toEqual([1]);
	expect(
		(await extract("a.ts", "export const run = (x:number) => x+1")).symbols[0],
	).toMatchObject({ name: "run", exported: true });
	expect(
		(
			await extract(
				"a.py",
				'class Foo:\n def go(self): pass\nif __name__ == "__main__": go()',
			)
		).entries,
	).toEqual([3]);
});
