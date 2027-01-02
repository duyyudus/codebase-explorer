import { parse, type SgNode } from "@ast-grep/napi";
import "../analyzers/parsers";
import type { Location } from "../../guide";
import { imports, modules } from "./python-imports";
import type { Sources } from "./roots";

// Flask replaces a blueprint's own prefix when registration supplies one.
type Mount = { parent: string; prefix?: string; replaces: boolean };
const id = (path: string, name: string) => path + "#" + name;

function literalPrefix(args: SgNode[]) {
	if (args.some((a) => a.kind() === "dictionary_splat")) return;
	const arg = args.find((a) =>
		/^(?:url_)?prefix$/.test(a.field("name")?.text() ?? ""),
	);
	if (!arg) return "";
	return arg
		.field("value")
		?.text()
		.match(/^(['"])(\/[^'"\s]*|)\1$/)?.[2];
}

// Resolve literal Python router mounts, keeping multiple paths and refusing
// to invent a prefix when a branch is dynamic or cyclic.
export function mountRoutes(texts: Sources, roots: Location[]) {
	if (!roots.some((r) => r.router)) return;
	const paths = modules(texts);
	const parents = new Map<string, Mount[]>();
	const prefixes = new Map<string, string | undefined>();
	for (const [path, text] of texts) {
		if (
			!path.endsWith(".py") ||
			!/(?:include_router|register_blueprint|Router|FastAPI|Blueprint)\s*\(/.test(
				text,
			)
		)
			continue;
		const tree = parse("python", text).root();
		const resolve = imports(tree, path, paths);
		const localResolvers = new Map<number, ReturnType<typeof imports>>();
		for (const call of tree.findAll({ rule: { kind: "call" } })) {
			const fn = call.field("function")?.text() ?? "";
			const mount = fn.match(/^(\w+)\.(?:include_router|register_blueprint)$/);
			if (!mount && !/(?:Router|FastAPI|Blueprint)$/.test(fn)) continue;
			const args =
				call
					.field("arguments")
					?.children()
					.filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
			const prefix = literalPrefix(args);
			if (mount) {
				const arg =
					args.find((a) => a.field("name")?.text() === "router") ?? args[0];
				const ref =
					arg?.kind() === "keyword_argument"
						? arg.field("value")?.text()
						: arg?.text();
				const block = call
					.ancestors()
					.find((n) => n.kind() === "function_definition")
					?.field("body");
				let child = ref && resolve(ref);
				if (block && ref) {
					const line = block.range().start.line;
					const local = localResolvers.get(line) ?? imports(block, path, paths);
					localResolvers.set(line, local);
					const bound = local(ref);
					if (bound && bound !== id(path, ref)) child = bound;
				}
				if (!child) continue;
				const list = parents.get(child) ?? [];
				list.push({
					parent: id(path, mount[1]),
					prefix,
					replaces: fn.endsWith(".register_blueprint") && !!prefix,
				});
				parents.set(child, list);
			} else {
				const assignment = call.parent();
				if (assignment?.kind() !== "assignment") continue;
				const name = assignment.field("left")?.text();
				if (!name || !/^\w+$/.test(name)) continue;
				const key = id(path, name);
				prefixes.set(key, prefixes.has(key) ? undefined : prefix);
			}
		}
	}
	const cache = new Map<string, string[]>();
	function owner(key: string) {
		const seen = new Set<string>();
		let current = key;
		while (!seen.has(current)) {
			seen.add(current);
			const edges = parents.get(current);
			if (!edges?.length) return current;
			if (edges.length !== 1) break;
			current = edges[0].parent;
		}
		return key;
	}
	function expand(key: string, stack: Set<string>): string[] {
		if (stack.size > 24 || stack.has(key)) return [];
		const old = cache.get(key);
		if (old) return old;
		const local = prefixes.has(key) ? prefixes.get(key) : "";
		if (local === undefined) return ["?"];
		const mounts = parents.get(key);
		if (!mounts) return [local];
		stack.add(key);
		const values = new Set<string>();
		for (const mount of mounts) {
			if (mount.prefix === undefined) {
				values.add("?" + local);
				continue;
			}
			for (const parent of expand(mount.parent, stack)) {
				values.add(parent + mount.prefix + (mount.replaces ? "" : local));
				if (values.size >= 32) break;
			}
			if (values.size >= 32) break;
		}
		stack.delete(key);
		const out = [...values].sort();
		cache.set(key, out);
		return out;
	}
	for (const root of roots) {
		if (!root.router?.endsWith("@module")) continue;
		const key = id(root.path, root.router.split("@")[0]);
		if (!parents.has(key) && !prefixes.has(key)) continue;
		const route = root.label.split(" ")[1];
		root.routeScope = owner(key);
		const urls = expand(key, new Set()).map((p) =>
			(p + route).replace(/\/{2,}/g, "/"),
		);
		const known = urls.filter((u) => !u.startsWith("?"));
		if (known.length) root.routePaths = known;
		if (!known.length && urls.length === 1) root.routeSuffix = urls[0].slice(1);
	}
}
