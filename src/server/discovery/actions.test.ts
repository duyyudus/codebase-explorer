import { expect, test } from "vitest";
import type { Workflow } from "../../guide";
import type { Snapshot } from "../../index-model";
import { rank } from "./ranking";
import { declared } from "./roots";

test("route declarations use literal paths, even across lines and stacked decorators", () => {
	const source = [
		"@api.post(",
		'    "", response_model=Result,',
		")",
		"@wrapper",
		"async def submit(): pass",
		'@api.get(prefix + "/dynamic")',
		"def dynamic(): pass",
		'@api.get("/things/{key}")',
		"def detail(): pass",
	].join("\n");
	const repo = {
		analysis: {
			"api.py": {
				definitions: [5, 7, 9].map((line) => ({ line, kind: "function" })),
			},
		},
	} as unknown as Snapshot;
	expect(declared(repo, new Map([["api.py", source]]))).toEqual([
		{ path: "api.py", line: 5, router: "api@module", label: "POST /" },
		{
			path: "api.py",
			line: 9,
			router: "api@module",
			label: "GET /things/{key}",
		},
	]);
});
test("class controllers and Flask views share the route model without matching other decorators", () => {
	const locate = (source: string, lines: number[]) =>
		declared(
			{
				analysis: {
					"api.py": {
						definitions: lines.map((line) => ({ line, kind: "method" })),
					},
				},
			} as unknown as Snapshot,
			new Map([["api.py", source]]),
		).map((e) => [e.line, e.label, e.router]);
	expect(
		locate(
			`@controller(router)
class Plans:
    @router.get("/{id}")
    def one(self): pass`,
			[4],
		),
	).toEqual([[4, "GET /{id}", "router@module"]]);
	const views = `def build():
    @bp.route("/")
    @bp.route("/index", methods=["GET", "POST"])
    def index(): pass
    @bp.route("/<int:id>/x", methods=["POST"])
    def save(id): pass
    return bp`;
	expect(locate("from flask import Blueprint\n" + views, [5, 7])).toEqual([
		[5, "GET /", "bp@1"],
		[7, "POST /{id}/x", "bp@1"],
	]);
	expect(locate(views, [4, 6])).toEqual([]);
});
function route(
	path: string,
	line: number,
	title: string,
	handlerCalls: number,
): Workflow {
	const entry = { path, line, label: "GET /" };
	return { title, entry, steps: [entry], reason: entry.label, handlerCalls };
}
test("unlinked actions spread across handlers, with distinct activity separate from linked evidence", () => {
	const workflows = [
		route("a.py", 1, "one", 5),
		route("a.py", 2, "two", 4),
		route("b.py", 1, "three", 3),
		route("c.py", 1, "one", 5),
	];
	const picks = rank({
		entries: [],
		reading: [],
		components: [],
		links: [],
		workflows,
	});
	expect(picks.slice(0, 2).map((p) => p.title)).toEqual(["one", "three"]);
	expect(picks[0].why).toContain("0 linked calls");
	expect(picks[0].why).toContain("5 distinct handler calls");
	expect(picks).toHaveLength(4);
});
