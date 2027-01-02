import { expect, test } from "vitest";
import type { Workflow } from "../../guide";
import { rank } from "./ranking";
import { describeResources } from "./resources";

function handlers(name: string, routes: string[]): Workflow[] {
	return routes.map((label, i) => {
		const entry = {
			path: name + ".py",
			line: i + 1,
			label,
			router: "api@module",
			routeScope: "app",
			routePaths: ["/api/v1/" + name + label.split(" ")[1]],
		};
		return { entry, steps: [entry], title: name + " " + i, reason: label };
	});
}
function picks(workflows: Workflow[]) {
	return rank({
		entries: [],
		reading: [],
		links: [],
		components: [],
		workflows,
	}).map((p) => p.title);
}
test("recommend documented resources first, then a different resource before repeating", () => {
	for (const name of ["ponds", "crates"]) {
		const list = [
			...handlers("outlets", ["GET /", "POST /", "GET /{id}"]),
			...handlers(name, ["GET /", "POST /", "GET /{id}"]),
		];
		describeResources(list, "Explore " + name);
		expect(picks(list)[0]).toBe(name + " 1");
		expect(picks(list)[1]).toBe("outlets 1");
		expect(picks([...list].reverse())).toEqual(picks(list));
	}
});
test("count referring resources once and avoid duplicate or ambiguous routes", () => {
	const list = [
		...handlers("branches", ["GET /", "POST /"]),
		...handlers("events", ["GET /{branch_id}", "POST /{branch_id}"]),
		...handlers("unused", ["POST /"]),
	];
	const ambiguous = handlers("branches", ["POST /"])[0];
	ambiguous.entry.routePaths = ["/projects", "/groups"];
	list.push(ambiguous);
	describeResources(list, "");
	expect(list[0].resource?.related).toBe(1);
	expect(list[4].resource).toBeUndefined();
	expect(ambiguous.resource).toBeUndefined();
});
test("action-oriented APIs and administrative namespaces have separate profiles", () => {
	const list = handlers("notes", [
		"POST /draft",
		"POST /deliver",
		"GET /preview",
	]);
	const admin = handlers("admin/notes", ["GET /", "POST /"]);
	describeResources([...list, ...admin], "");
	expect(list[0].resource?.operations).toBe(3);
	expect(admin[0].resource?.restricted).toBe(true);
	expect(admin[0].resource?.key).not.toBe(list[0].resource?.key);
});
test("leave a catalog without HTTP workflows alone", () => {
	const entry = { path: "lib/main.cpp", label: "tool · executable", line: 4 };
	const list = [{ entry, steps: [entry], title: "tool", reason: entry.label }];
	const before = structuredClone(list);
	describeResources(list, "tool");
	expect(list).toEqual(before);
});
test("exact request examples respect verbs, path boundaries and ambiguous mounts", () => {
	const list = handlers("orchards", [
		"POST /pick",
		"GET /pick",
		"POST /pickled",
		"GET /bins",
		"GET /fruit",
	]);
	list[4].entry.routePaths?.push("/other");
	describeResources(
		list,
		"POST /api/v1/orchards/pick\n`/api/v1/orchards/bins` and `/api/v1/orchards/fruit`",
	);
	expect(list.filter((w) => w.readmeRoute)).toEqual([list[0], list[3]]);
	describeResources(list, "");
	expect(list.some((w) => w.readmeRoute)).toBe(false);
});
test("separate sibling collection routers under a common prefix", () => {
	const list = ["vessels", "ports"].flatMap((n) =>
		handlers("fleet/" + n, ["POST /", "GET /", "GET /{id}"]),
	);
	describeResources(list, "");
	expect(list.map((w) => w.resource?.name)).toEqual([
		"vessels",
		"vessels",
		"vessels",
		"ports",
		"ports",
		"ports",
	]);
});
test("give a documented multi-client resource one representative boost", () => {
	const list = handlers("orchards", [
		"GET /",
		"POST /",
		"POST /collect",
		"POST /pack",
		"GET /reports",
	]);
	for (const w of list) w.reason = "Matched client and route";
	describeResources(list, "Orchards");
	expect(picks(list)[0]).toBe(list[1].title);
});
