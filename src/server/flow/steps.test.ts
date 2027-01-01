import { expect, test } from "vitest";
import { indexRepository } from "../indexer";
import { stepContext } from "./context";
import { flows } from "./service";
import { steps } from "./steps";

test.each([
	[
		"worker.py",
		"def work(x):\n    while x:\n        if stop(x):\n            break\n        x = next_item(x)\n    return x",
	],
	[
		"worker.ts",
		"function work(x:number){ while (x){ if (stop(x)) break; x = next_item(x); } return x; }",
	],
	[
		"worker.cpp",
		"int work(int x){ while (x){ if(stop(x)) break; x = next_item(x); } return x; }",
	],
])("scope input, assignment, guard and exit for %s", async (path, source) => {
	const flow = await steps(
		{ path, symbol: 0 },
		{
			errors: [],
			imports: [],
			definitions: [
				{
					line: 1,
					column: 1,
					endLine: source.split("\n").length,
					endColumn: source.length + 1,
					name: "work",
					kind: "function",
				},
			],
		},
		source,
		new Map(),
	);
	expect(flow.steps.find((s) => s.name === "next_item")).toMatchObject({
		input: "(x)",
		output: "x",
	});
	expect(flow.steps.find((s) => s.name === "break")?.guards).toHaveLength(2);
});
test("follow an order to its implementation and refuse stale source", async () => {
	const root = "tests/fixtures/storefront",
		repo = await indexRepository(root, [], { workers: 1 });
	const load = flows(root, () => repo);
	const path = "api/routes/orders.py",
		a = repo.analysis[path];
	const origin = {
		path,
		symbol: a.definitions.findIndex((d) => d.name === "place_order"),
	};
	await expect(load(origin, "stale")).rejects.toThrow();
	const f = await load(origin, a.sourceHash ?? "");
	const step = f.steps.find((s) => s.name === "submit");
	expect(step?.link?.target?.path).toBe("checkout/services/order.py");
	expect(step?.link?.target?.symbol).toBeDefined();
	expect(step?.output).toBe("Returned to caller");
	const context = await stepContext(
		root,
		repo,
		f,
		f.steps.findIndex((s) => s.name === "submit"),
	);
	expect(context.evidence[0]).toMatchObject({ path, line: 8 });
	expect(
		context.evidence.some(
			(e) => e.path === "checkout/services/order.py" && e.line === 9,
		),
	).toBe(true);
	await expect(stepContext(root, repo, f, -1)).rejects.toThrow();
	expect(context.flow?.confidence).toBe(step?.link?.confidence);
});
