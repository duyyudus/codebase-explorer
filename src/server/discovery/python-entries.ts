import type { Location } from "../../guide";
import type { SemanticGraph } from "../semantics";
import { literal, named, pythonModules } from "./python-modules";
import type { Sources } from "./roots";
import { routePath } from "./roots";

type Unit = SemanticGraph["units"][number];
type SymbolInfo = Unit["symbols"][number];
type Symbol = { path: string; name: string };
const sample =
	/(^|\/)(?:examples?|docs?|tutorials?|migrations|fixtures|benchmarks?)\//;

export function pythonEntries(
	graph: Pick<SemanticGraph, "units">,
	texts: Sources,
	readme: string,
	existing: Location[],
) {
	const python = pythonModules(texts);
	const { paths, follow } = python;
	const units = new Map(
		graph.units.filter((u) => texts.has(u.path)).map((u) => [u.path, u]),
	);
	const seen = new Set(existing.map((e) => e.path + ":" + e.line));
	const results: Location[] = [];
	const apis = new Map<string, Symbol & { alias: string }>();
	function expose(target: string | undefined, alias: string, inside = "") {
		const found = follow(target);
		if (found?.path.startsWith(inside))
			apis.set(found.key, { ...found, alias });
	}
	function add(path: string, s: SymbolInfo, label: string, router?: string) {
		const key = path + ":" + s.line;
		if (seen.has(key)) return;
		seen.add(key);
		results.push({ path, line: s.line, label, ...(router ? { router } : {}) });
	}
	function route(target: string | undefined, label: string, asView = false) {
		if (!target) return;
		const [path, ref] = target.split("#");
		const defs = units
			.get(path)
			?.symbols.filter(
				(s) =>
					[s.owner, s.name].filter(Boolean).join(".") === ref &&
					(asView
						? s.kind === "type"
						: s.kind === "function" || s.kind === "method"),
			);
		if (defs?.length === 1) add(path, defs[0], label + " · " + ref);
	}
	// Register each HTTP method implemented by a resource or view class.
	function methods(target: string | undefined, url: string, router: string) {
		const found = follow(target);
		for (const s of found ? (units.get(found.path)?.symbols ?? []) : [])
			if (
				found &&
				s.kind === "method" &&
				s.owner === found.name &&
				/^(?:get|post|put|patch|delete)$/.test(s.name)
			)
				add(found.path, s, s.name.toUpperCase() + " " + url, router);
	}
	// An example import names a public surface even when the package initializer is
	// empty. A star import exposes the public names of a single-module library.
	for (const m of readme.matchAll(
		/^\s*(?:>>> )?from\s+([\w.]+)\s+import\s+(\*|[\w ,]+)/gm,
	)) {
		const path = paths.get(m[1]);
		if (!path || (m[2] === "*" && sample.test(path))) continue;
		const names = m[2] === "*" ? python.exportsOf(path) : m[2].split(",");
		for (const part of names) {
			const name = part.trim().split(/\s+/)[0];
			if (name && !name.startsWith("_")) expose(path + "#" + name, name);
		}
	}
	for (const [path, text] of texts) {
		if (!path.endsWith(".py") || sample.test(path)) continue;
		const pkg =
			path.endsWith("/__init__.py") &&
			!texts.has(path.split("/").slice(0, -2).concat("__init__.py").join("/"));
		const django = /from\s+django\.urls\s+import/.test(text);
		const command =
			/\.command\s*\(/.test(text) &&
			/\b(?:import|from)\s+(?:click|typer)\b/.test(text);
		const registers =
			/\.(?:add_api_route|add_resource|add_url_rule)\s*\(|@\w+\.route\s*\(/.test(
				text,
			);
		if (!pkg && !django && !command && !registers) continue;
		const { tree, resolve } = python.module(path);
		if (pkg)
			for (const name of python.exportsOf(path))
				if (!name.startsWith("_"))
					expose(path + "#" + name, name, path.slice(0, -11));
		if (!django && !command && !registers) continue;
		for (const call of tree.findAll({ rule: { kind: "call" } })) {
			const fn = call.field("function")?.text(),
				args = call.field("arguments");
			if (!fn || !args) continue;
			if (
				command &&
				/^\w+\.command$/.test(fn) &&
				call.parent()?.kind() === "decorator"
			) {
				const def = call.parent()?.parent()?.field("definition");
				const s = units
					.get(path)
					?.symbols.find(
						(s) =>
							s.line === (def?.range().start.line ?? -1) + 1 &&
							s.kind === "function",
					);
				if (s) add(path, s, "CLI · " + s.name);
				continue;
			}
			const nodes = named(args);
			if (call.parent()?.kind() === "decorator") {
				// Resource classes carry one route for all of their HTTP methods.
				const cls = call.parent()?.parent()?.field("definition");
				const url = literal(nodes[0]);
				if (
					/^\w+\.route$/.test(fn) &&
					cls?.kind() === "class_definition" &&
					(url === "" || url?.startsWith("/"))
				)
					methods(
						path + "#" + cls.field("name")?.text(),
						routePath(url),
						fn.split(".")[0] + "@" + path,
					);
				continue;
			}
			const registration = fn.match(/^(\w+)\.(add_resource|add_url_rule)$/);
			if (registration) {
				const url = nodes.map(literal).find((u) => u?.startsWith("/"));
				const view = (
					registration[2] === "add_resource"
						? nodes[0]
						: nodes
								.find((n) => n.field("name")?.text() === "view_func")
								?.field("value")
				)?.text();
				if (!url || !view) continue;
				const router = registration[1] + "@" + path;
				const cls =
					registration[2] === "add_resource"
						? view
						: view.match(/^([\w.]+)\.as_view\(/)?.[1];
				if (cls) methods(resolve(cls), routePath(url), router);
				else route(resolve(view), "URL pattern · " + url);
				continue;
			}
			const p = literal(nodes[0]),
				view = nodes[1]?.text();
			if (p === undefined || !view) continue;
			if (django && /^(?:path|re_path)$/.test(fn)) {
				const cls = view.match(/^([\w.]+)\.as_view\(/);
				route(resolve(cls?.[1] ?? view), "URL pattern · " + (p || "/"), !!cls);
			}
			if (fn.endsWith(".add_api_route") && p.startsWith("/")) {
				const owner = call
					.ancestors()
					.find((n) => n.kind() === "class_definition")
					?.field("name")
					?.text();
				const target =
					owner && /^self\.\w+$/.test(view)
						? path + "#" + owner + "." + view.slice(5)
						: resolve(view);
				route(target, "API route · " + p);
			}
		}
	}
	// Public methods of a class, then of its bases. Overrides come first.
	function expand(at: Symbol, alias: string) {
		const names = new Set<string>();
		let level = [at];
		for (let depth = 0; depth < 4 && level.length; depth++) {
			for (const cls of level) {
				const defs = new Map<string, SymbolInfo>();
				for (const s of units.get(cls.path)?.symbols ?? []) {
					if (s.owner !== cls.name || s.kind !== "method") continue;
					if (s.name.startsWith("_") && s.name !== "__call__") continue;
					// Python overload declarations precede the implementation.
					if (!names.has(s.name)) defs.set(s.name, s);
				}
				for (const s of defs.values()) {
					names.add(s.name);
					add(cls.path, s, "Public API · " + alias + "." + s.name);
				}
			}
			level = level.flatMap(python.bases);
		}
	}
	const classes: (Symbol & { alias: string })[] = [];
	for (const api of apis.values()) {
		const { path, name, alias } = api;
		const { values, resolve } = python.module(path);
		if (python.classOf(api)) {
			expand(api, alias);
			classes.push(api);
			continue;
		}
		const instance = python.constructed(values.get(name), resolve);
		if (instance) expand(instance, alias);
		const defs = units
			.get(path)
			?.symbols.filter(
				(s) => !s.owner && s.kind === "function" && s.name === name,
			);
		const last = defs?.at(-1);
		if (last) add(path, last, "Public API · " + alias);
	}
	// Directly exported classes keep their own names before attribute aliases.
	for (const cls of classes)
		for (const { name, target } of python.attributes(cls)) expand(target, name);
	return results;
}
