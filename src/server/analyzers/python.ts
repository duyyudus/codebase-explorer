import { parse, type SgNode } from "@ast-grep/napi";
import type {
	Analysis,
	Analyzer,
	ImportStatement,
	Snapshot,
} from "../../index-model";
import { span } from "./parsers";

export const python: Analyzer = {
	analyze(source) {
		const result: Analysis = { definitions: [], imports: [], errors: [] };
		const root = parse("python", source).root();
		function visit(node: SgNode, inClass = false) {
			const kind = node.kind();
			if (kind === "ERROR") {
				result.errors.push(`Syntax error at line ${span(node).line}`);
				return;
			}
			if (kind === "class_definition" || kind === "function_definition") {
				const name = node.field("name")?.text();
				if (name)
					result.definitions.push({
						...span(node),
						name,
						kind:
							kind === "class_definition"
								? "class"
								: inClass
									? "method"
									: "function",
					});
				inClass = kind === "class_definition";
			}
			if (
				kind === "import_statement" ||
				kind === "import_from_statement" ||
				kind === "future_import_statement"
			) {
				const base = node.field("module_name");
				const names = node
					.children()
					.filter(
						(n) =>
							n.id() !== base?.id() &&
							["aliased_import", "dotted_name", "wildcard_import"].includes(
								String(n.kind()),
							),
					)
					.map((n) => (n.field("name") ?? n).text().replaceAll(/\s/g, ""));
				result.imports.push({
					...span(node),
					text: node.text(),
					module:
						kind === "future_import_statement"
							? "__future__"
							: base?.text().replaceAll(/\s/g, ""),
					names,
				});
			}
			for (const child of node.children())
				if (child.isNamed() && !child.isLeaf()) visit(child, inClass);
				else if (
					child.kind() === "ERROR" ||
					(!child.isNamed() && !child.text())
				)
					result.errors.push(`Syntax error at line ${span(child).line}`);
		}
		visit(root);
		return result;
	},
};

// Resolve paths only within the indexed file set. No Python runtime or sys.path.
export function resolveImports(repo: Snapshot) {
	const modules = new Map<string, Set<string>>();
	const packageRoot = Object.hasOwn(repo.analysis, "__init__.py");
	for (const path of Object.keys(repo.analysis)) {
		if (!path.endsWith(".py")) continue;
		const key = path.replace(/\.py$/, "").replace(/(^|\/)__init__$/, "");
		const aliases = [key];
		if (key.startsWith("src/")) aliases.push(key.slice(4));
		if (packageRoot) aliases.push([repo.name, key].filter(Boolean).join("/"));
		for (const alias of aliases) {
			const paths = modules.get(alias) ?? new Set();
			paths.add(path);
			modules.set(alias, paths);
		}
	}
	function resolve(from: string, stmt: ImportStatement, name: string) {
		const spec = stmt.module ?? name;
		const dots = spec.match(/^\.+/)?.[0].length ?? 0;
		const dir = from.split("/").slice(0, -1);
		const relative = dots > 0;
		if (
			relative &&
			dots >
				dir.length +
					Number(packageRoot) -
					Number(dir[0] === "src" && !repo.analysis["src/__init__.py"])
		)
			return [];
		const base = [
			...(relative ? dir.slice(0, dir.length - dots + 1) : []),
			...spec.slice(dots).split("."),
		]
			.filter(Boolean)
			.join("/");
		const lookup = (key: string) =>
			[...(modules.get(key) ?? [])].filter(
				(p) =>
					!relative ||
					p === `${key}.py` ||
					p === [key, "__init__.py"].filter(Boolean).join("/"),
			);
		const parent = lookup(base);
		if (parent.length > 1) return parent;
		if (stmt.module && name !== "*") {
			const sub = lookup([base, name].filter(Boolean).join("/"));
			if (sub.length) return sub;
		}
		return parent;
	}
	for (const [from, analysis] of Object.entries(repo.analysis)) {
		if (!from.endsWith(".py")) continue;
		for (const stmt of analysis.imports) {
			const targets = new Set<string>();
			for (const name of stmt.names) {
				const found = resolve(from, stmt, name);
				if (found.length === 1) targets.add(found[0]);
				else
					repo.issues.push({
						path: from,
						line: stmt.line,
						external: !found.length && !stmt.module?.startsWith("."),
						message: `${found.length ? "Ambiguous" : stmt.module?.startsWith(".") ? "Unresolved relative import" : "External or unresolved"} · ${stmt.text} (${name})`,
					});
			}
			for (const to of targets)
				repo.sites.push({
					from,
					to,
					line: stmt.line,
					column: stmt.column,
					text: stmt.text,
				});
		}
	}
}
