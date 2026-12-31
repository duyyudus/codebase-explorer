import { setImmediate } from "node:timers/promises";
import { parseAsync, type SgNode } from "@ast-grep/napi";
import { family } from "../../symbols";
import { normalize } from "../analyzers/recovery";
import { grammar } from "../analyzers/syntax";
import { arity, typeHint } from "./hints";

export type Point = { line: number; column: number };
export type Occurrence = Point & {
	name: string;
	scope: number;
	role: "use" | "call" | "function" | "prototype" | "type" | "local";
	owner?: string;
	qualifier?: string;
	type?: string;
	arity?: number;
};
export type Alias = {
	name: string;
	original: string;
	line: number;
	scope: number;
};
export type Facts = {
	aliases: Alias[];
	path: string;
	parents: number[];
	items: Occurrence[];
};
export function identity(path: string, o: Occurrence) {
	return JSON.stringify([path, o.owner, o.name, o.role, o.line, o.column]);
}

const functions =
	/^(function_definition|function_declaration|method_definition|arrow_function|function_expression|lambda|lambda_expression)$/;
const containers =
	/^(class_definition|class_declaration|class_specifier|struct_specifier|interface_declaration|namespace_definition|internal_module)$/;
function declarator(node: SgNode) {
	let d = node.field("declarator");
	while (d && d.kind() !== "function_declarator" && d.field("declarator"))
		d = d.field("declarator");
	return d;
}
export async function extractFacts(
	path: string,
	text: string,
	recovery: string[] = [],
	focus?: string,
): Promise<Facts | undefined> {
	const lang = recovery.some((r) => r.startsWith("C header grammar"))
		? "c"
		: grammar(path);
	if (!lang || text.length > 1024 * 1024) return;
	const input = recovery.some((r) => r.includes("normalization"))
		? normalize(text, /\.cuh?$/i.test(path), new Set())
		: text;
	const root = (await parseAsync(lang, input)).root();
	// Parse the entire translation unit. A plain native name needs its ancestor
	// scopes and every same-name binding, including shadowing declarations.
	if (focus && family(path) === "native" && input.length < 250000) {
		const partial = await collect(root, path, input, focus);
		if (!partial?.items.some((item) => item.qualifier && item.name === focus))
			return partial;
	}
	// A member lookup can depend on a differently named receiver declaration.
	return collect(root, path, input);
}
async function collect(
	root: SgNode,
	path: string,
	input: string,
	focus?: string,
): Promise<Facts | undefined> {
	const aliases: Alias[] = [];
	const parents = [-1],
		items: Occurrence[] = [];
	const native = family(path) === "native";
	const bindings = new Map<
		number,
		Omit<Occurrence, "line" | "column" | "name">
	>();
	const stack: [SgNode, number, string, string][] = [[root, 0, "", ""]];
	let count = 0;
	while (stack.length) {
		if (++count > 300000) return;
		if (count % 4096 === 0) await setImmediate();
		const entry = stack.pop();
		if (!entry) break;
		const [node, scope, owner, parent] = entry;
		if (focus) {
			const { start, end } = node.range();
			if (!input.slice(start.index, end.index).includes(focus)) continue;
		}
		const k = String(node.kind());
		if (
			k === "aliased_import" ||
			k === "import_specifier" ||
			k === "namespace_import" ||
			k === "import_clause" ||
			k === "dotted_name"
		) {
			const original = node.field("name")?.text() ?? node.text();
			const id = node.children().find((n) => n.kind() === "identifier");
			const alias =
				node.field("alias")?.text() ??
				(k === "import_clause" || k === "namespace_import"
					? id?.text()
					: undefined);
			if (
				alias ||
				k === "import_specifier" ||
				(k === "dotted_name" &&
					parent === "import_from_statement" &&
					node.parent()?.field("module_name")?.id() !== node.id())
			) {
				const stmt = [node, ...node.ancestors()].find((n) =>
					/^(import_statement|import_from_statement)$/.test(String(n.kind())),
				);
				if (stmt)
					aliases.push({
						name: alias ?? original,
						original:
							k === "namespace_import" ||
							(stmt.kind() === "import_statement" && family(path) === "python")
								? "*"
								: k === "import_clause"
									? "default"
									: original,
						line: stmt.range().start.line + 1,
						scope,
					});
			}
		}
		let next = scope,
			inner = owner;
		const bind = (id: SgNode | null | undefined, role: Occurrence["role"]) => {
			if (!id) return;
			const tail = id.field("name") ?? id;
			const prefix = id.field("scope")?.text();
			bindings.set(tail.id(), {
				role,
				scope,
				owner: prefix || owner || undefined,
				type: role === "local" ? typeHint(node) : undefined,
				arity:
					role === "function" || role === "prototype"
						? arity(
								node.field("parameters") ??
									declarator(node)?.field("parameters"),
							)
						: undefined,
			});
		};
		if (functions.test(k) || containers.test(k)) {
			const d = declarator(node);
			const name = node.field("name") ?? d?.field("declarator");
			bind(name, containers.test(k) ? "type" : "function");
			if (name) inner = [owner, name.text()].filter(Boolean).join("::");
			next = parents.push(scope) - 1;
		} else if (
			k === "declaration" ||
			k === "field_declaration" ||
			k === "parameter_declaration"
		) {
			const d = declarator(node);
			if (d?.kind() === "function_declarator") {
				bind(d.field("declarator"), "prototype");
				next = parents.push(scope) - 1;
			} else bind(d, "local");
		} else if (k === "variable_declarator") bind(node.field("name"), "local");
		else if (k === "assignment" && family(path) === "python")
			bind(node.field("left"), "local");
		else if (
			/^(required_parameter|optional_parameter|default_parameter|typed_parameter)$/.test(
				k,
			)
		)
			bind(
				node.field("pattern") ?? node.field("name") ?? node.children()[0],
				"local",
			);
		else if (
			/^(statement_block|compound_statement|for_statement|for_in_statement|catch_clause)$/.test(
				k,
			) &&
			family(path) !== "python"
		)
			next = parents.push(scope) - 1;
		if (
			/^(identifier|type_identifier|field_identifier|property_identifier|namespace_identifier|shorthand_property_identifier)$/.test(
				k,
			)
		) {
			const start = node.range().start;
			const binding = bindings.get(node.id());
			const group =
				/^(qualified_identifier|member_expression|field_expression|attribute)$/.test(
					parent,
				)
					? node.parent()
					: null;
			const qualifier =
				group?.children().at(-1)?.id() === node.id()
					? group.children()[0]?.text()
					: undefined;
			const call = qualifier
				? group?.parent()
				: /^(call|call_expression)$/.test(parent)
					? node.parent()
					: null;
			const argc = call ? arity(call.field("arguments")) : undefined;
			const param =
				!native &&
				/^(parameters|formal_parameters|lambda_parameters)$/.test(parent);
			items.push({
				name: node.text(),
				arity: argc,
				qualifier,
				line: start.line + 1,
				column: start.column + 1,
				scope,
				role: param
					? "local"
					: argc !== undefined || /^(call|call_expression)$/.test(parent)
						? "call"
						: "use",
				...binding,
			});
			continue;
		}
		if (node.isLeaf()) continue;
		const children = node.children();
		for (let i = children.length - 1; i >= 0; i--)
			if (children[i].isNamed()) stack.push([children[i], next, inner, k]);
	}
	return { path, parents, items, aliases };
}
