import { expect, test } from "vitest";
import { buildGuide } from "../guide";
import { indexRepository } from "../indexer";
import { workflowContext } from "./context";

test("rank declared CLI before HTTP, ignore main methods and verify model context", async () => {
	const root = "tests/fixtures/workflows";
	const repo = await indexRepository(root, [], { workers: 1 });
	const guide = await buildGuide(root, repo);
	expect(guide.workflows?.map((w) => w.title)).toEqual([
		"CLI · serve → cli",
		"Send message",
	]);
	const path = "backend/app/server.py";
	const selection = {
		path,
		symbol: repo.analysis[path].definitions.findIndex(
			(d) => d.name === "send_message",
		),
	};
	const data = await workflowContext(root, repo, guide, selection, 1);
	expect(data.evidence[0].path).toBe("client.ts");
	expect(data.evidence.some((e) => e.text.includes("def save_message"))).toBe(
		true,
	);
	await expect(
		workflowContext(root, repo, guide, selection, 0),
	).rejects.toThrow("current workflow");
});
