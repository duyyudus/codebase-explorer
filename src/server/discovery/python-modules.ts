import { parse, type SgNode } from "@ast-grep/napi";
import "../analyzers/parsers";
import { imports, modules, starImports, topLevel } from "./python-imports";
import type { Sources } from "./roots";

export const named = (node: SgNode) =>
	node.children().filter((n) => n.isNamed() && n.kind() !== "comment");
export const literal = (n?: SgNode | null) =>
	n?.kind() === "string"
		? n.text().match(/^(['"])([^'"\\]*)\1$/)?.[2]
		: undefined;
const unwrap = (node: SgNode) =>
	node.kind() === "decorated_definition"
		? (node.field("definition") ?? node)
		: node;
const assigned = (node: SgNode) => {
	const a = node.kind() === "expression_statement" ? node.children()[0] : node;
	return a?.kind() === "assignment" ? a : undefined;
};
type Resolve = ReturnType<typeof imports>;

// Parse modules on demand and follow names through package initializers.
export function pythonModules(texts: Sources) {
	const paths = modules(texts);
	const cache = new Map<string, ReturnType<typeof load>>();
	function load(path: string) {
		const tree = parse("python", texts.get(path) ?? "").root();
		const definitions = new Map<string, SgNode>();
		const values = new Map<string, SgNode | null>();
		for (const node of topLevel(tree)) {
			const def = unwrap(node);
			const name = def.field("name")?.text();
			if (
				name &&
				["class_definition", "function_definition"].includes(String(def.kind()))
			)
				definitions.set(name, def);
			const a = assigned(node),
				left = a?.field("left"),
				right = a?.field("right");
			if (left?.kind() === "identifier" && right)
				values.set(left.text(), values.has(left.text()) ? null : right);
		}
		return {
			tree,
			definitions,
			values,
			stars: starImports(tree, path, paths),
			resolve: imports(tree, path, paths),
		};
	}
	function module(path: string) {
		const old = cache.get(path);
		if (old) return old;
		const value = load(path);
		cache.set(path, value);
		return value;
	}
	// A cycle, an external module or an ambiguous import ends without a target.
	function follow(target: string | undefined) {
		const seen = new Set<string>();
		while (target && !seen.has(target) && seen.size < 8) {
			seen.add(target);
			const [path, name] = target.split("#");
			if (!texts.has(path)) return;
			const m = module(path);
			if (m.definitions.has(name) || m.values.get(name))
				return { path, name, key: target };
			target = m.resolve(name);
			if (target !== path + "#" + name) continue;
			// Two star imports of the same name are ambiguous without running them.
			const sources = m.stars.filter((s) => exportsOf(s).includes(name));
			target = sources.length === 1 ? sources[0] + "#" + name : undefined;
		}
	}
	// Explicit __all__ wins. Otherwise use package-level imports and definitions,
	// never names nested inside helpers.
	function exportsOf(path: string, seen = new Set<string>()): string[] {
		if (seen.has(path)) return [];
		seen.add(path);
		const { tree, definitions, values, stars } = module(path);
		const all = values.get("__all__");
		if (all && ["list", "tuple"].includes(String(all.kind())))
			return named(all)
				.map(literal)
				.filter((s): s is string => s !== undefined);
		const names = new Set(definitions.keys());
		for (const node of topLevel(tree)) {
			if (node.kind() !== "import_from_statement") continue;
			const children = node.children();
			for (const child of children.slice(
				children.findIndex((n) => n.text() === "import") + 1,
			))
				if (child.kind() === "aliased_import" || child.kind() === "dotted_name")
					names.add(child.field("alias")?.text() ?? child.text());
		}
		for (const star of stars)
			for (const name of exportsOf(star, seen))
				if (!name.startsWith("_")) names.add(name);
		return [...names];
	}
	// Resolve Class(...) to a class defined in this repository.
	function constructed(value: SgNode | null | undefined, ...scopes: Resolve[]) {
		if (value?.kind() !== "call") return;
		const name = value.field("function")?.text() ?? "";
		for (const resolve of scopes) {
			const found = follow(resolve(name));
			if (found && classOf(found)) return found;
		}
	}
	function classOf({ path, name }: { path: string; name: string }) {
		const node = module(path).definitions.get(name);
		return node?.kind() === "class_definition" ? node : undefined;
	}
	function bases(at: { path: string; name: string }) {
		const list = classOf(at)?.field("superclasses");
		const { resolve } = module(at.path);
		return (list ? named(list) : []).flatMap((n) => {
			const base = follow(resolve(n.text().replace(/\[[\s\S]*$/, "")));
			return base && classOf(base) ? [base] : [];
		});
	}
	// Public attributes that construct another class, such as client.messages.
	function attributes(at: { path: string; name: string }) {
		const body = classOf(at)?.field("body");
		const { resolve } = module(at.path);
		const out: { name: string; target: { path: string; name: string } }[] = [];
		for (const node of body ? named(body) : []) {
			let name = assigned(node)?.field("left")?.text();
			let target = constructed(assigned(node)?.field("right"), resolve);
			const def = unwrap(node);
			if (
				def !== node &&
				def.kind() === "function_definition" &&
				/^@(?:\w+\.)*(?:cached_)?property\b/.test(node.text())
			) {
				name = def.field("name")?.text();
				const block = def.field("body");
				const result = block
					? named(block).find((n) => n.kind() === "return_statement")
					: undefined;
				if (block && result)
					target = constructed(
						named(result)[0],
						imports(block, at.path, paths),
						resolve,
					);
			}
			if (name && !name.startsWith("_") && target) out.push({ name, target });
		}
		return out;
	}
	return {
		paths,
		module,
		follow,
		exportsOf,
		constructed,
		classOf,
		bases,
		attributes,
	};
}
