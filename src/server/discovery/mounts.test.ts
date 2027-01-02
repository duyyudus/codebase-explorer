import { expect, test } from "vitest";
import type { Location } from "../../guide";
import { boundaries } from "./http";
import { mountRoutes } from "./mounts";

function example(prefix: string) {
	const sources = new Map([
		[
			"api/start.py",
			`from api.v1 import router as v1
app = FastAPI()
app.include_router(
    v1,
    prefix=${prefix}
)`,
		],
		[
			"api/v1.py",
			`from . import garden as g
router=APIRouter(prefix="/v1")
router.include_router(g.routes,prefix="/north")`,
		],
		["api/garden.py", `routes = APIRouter(tags=["public"], prefix="/trees")`],
		["web.ts", 'fetch("/api/v1/north/trees/{id}")'],
	]);
	const route: Location = {
		path: "api/garden.py",
		router: "routes@module",
		label: "GET /{key}",
		line: 8,
	};
	mountRoutes(sources, [route]);
	return { route, sources };
}
test("resolve nested, aliased and relative mounts for actual HTTP matching", () => {
	const { route, sources } = example('"/api"');
	expect(route.routePaths).toEqual(["/api/v1/north/trees/{key}"]);
	expect(boundaries(sources, [route])[0]?.handlers).toEqual([route]);
});
test("preserve only the suffix of a dynamic mount and avoid false links", () => {
	const { route, sources } = example("settings.prefix");
	sources.set("web.ts", 'fetch("/v1/north/trees/{id}")');
	expect(route.routeSuffix).toBe("/v1/north/trees/{key}");
	expect(route.routePaths).toBeUndefined();
	expect(boundaries(sources, [route])).toEqual([]);
});
test("local imports, multiple mounts and cycles", () => {
	const root: Location = {
		path: "forest.py",
		router: "api@module",
		label: "GET /",
		line: 3,
	};
	const sources = new Map([
		["forest.py", "api=APIRouter()"],
		[
			"boot.py",
			`def build(app):
    from forest import api as f
    app.include_router(f,prefix="/a")
    app.include_router(f,prefix="/b")`,
		],
	]);
	mountRoutes(sources, [root]);
	expect(root.routePaths).toEqual(["/a/", "/b/"]);
	const cycle: Location = {
		path: "one.py",
		router: "a@module",
		label: "POST /",
		line: 1,
	};
	mountRoutes(
		new Map([["one.py", "a.include_router(b)\nb.include_router(a)"]]),
		[cycle],
	);
	expect(cycle.routePaths).toBeUndefined();
});
test("a Flask registration prefix replaces the blueprint prefix", () => {
	const route: Location = {
		path: "views.py",
		router: "bp@module",
		label: "GET /list",
		line: 3,
	};
	mountRoutes(
		new Map([
			["views.py", 'bp = Blueprint("items", __name__, url_prefix="/items")'],
			[
				"app.py",
				"from views import bp\napp.register_blueprint(bp, url_prefix='/v1')",
			],
		]),
		[route],
	);
	expect(route.routePaths).toEqual(["/v1/list"]);
});
