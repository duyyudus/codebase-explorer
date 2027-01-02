import type { SgNode } from "@ast-grep/napi";
import type { Sources } from "./roots";

const id = (path: string, name: string) => path + "#" + name;
export function modules(texts: Sources) {
	const paths = new Map<string, string | null>();
	for (const path of texts.keys()) {
		if (!path.endsWith(".py")) continue;
		const parts = path.replace(/(\/__init__)?\.py$/, "").split("/");
		for (let i = 0; i < parts.length; i++) {
			const suffix = parts.slice(i).join(".");
			paths.set(suffix, paths.has(suffix) ? null : path);
		}
	}
	return paths;
}

// Conditional and fallback imports still run at module level. Function and class
// bodies do not.
export function topLevel(root: SgNode): SgNode[] {
	return root
		.children()
		.flatMap((node) =>
			[
				"if_statement",
				"try_statement",
				"else_clause",
				"elif_clause",
				"except_clause",
				"block",
			].includes(String(node.kind()))
				? topLevel(node)
				: [node],
		);
}

function importedModule(statement: SgNode, path: string) {
	const mod = statement.field("module_name")?.text() ?? "";
	const dots = mod.match(/^\.+/)?.[0].length ?? 0;
	return dots
		? [...path.split("/").slice(0, -dots), mod.slice(dots)]
				.filter(Boolean)
				.join(".")
		: mod;
}
export function starImports(
	root: SgNode,
	path: string,
	paths: ReturnType<typeof modules>,
) {
	return topLevel(root).flatMap((node) => {
		if (
			node.kind() !== "import_from_statement" ||
			!node.children().some((c) => c.kind() === "wildcard_import")
		)
			return [];
		return paths.get(importedModule(node, path)) ?? [];
	});
}

export function imports(
	root: SgNode,
	path: string,
	paths: ReturnType<typeof modules>,
) {
	const refs = new Map<string, string | null>();
	for (const statement of topLevel(root)) {
		if (
			!["import_from_statement", "import_statement"].includes(
				String(statement.kind()),
			)
		)
			continue;
		const prefix = importedModule(statement, path);
		const children = statement.children();
		for (const n of children.slice(
			children.findIndex((c) => c.text() === "import") + 1,
		)) {
			if (n.kind() !== "dotted_name" && n.kind() !== "aliased_import") continue;
			const name = n.field("name")?.text() ?? n.text();
			const local = n.field("alias")?.text() ?? name;
			const target = [prefix, name].filter(Boolean).join(".");
			refs.set(local, refs.has(local) ? null : target);
		}
	}
	return (expression: string) => {
		if (!/^[\w.]+$/.test(expression)) return;
		let target = expression;
		for (const [alias, ref] of refs) {
			if (expression !== alias && !expression.startsWith(alias + ".")) continue;
			if (!ref) return;
			target = ref + expression.slice(alias.length);
			break;
		}
		const parts = target.split("."),
			symbol = parts.pop();
		if (!symbol) return;
		if (!parts.length) return id(path, symbol);
		const module = paths.get(parts.join("."));
		if (module) return id(module, symbol);
	};
}
