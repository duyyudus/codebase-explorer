import { setImmediate } from "node:timers/promises";
import { parseAsync, type SgNode } from "@ast-grep/napi";
import { family } from "../../symbols";
import { grammar } from "../analyzers/syntax";

export type Point = { line: number; column: number };
export type Occurrence = Point & {
	name: string;
	scope: number;
	role: "use" | "call" | "function" | "prototype" | "type" | "local";
	owner?: string;
};
export type Facts = { path: string; parents: number[]; items: Occurrence[] };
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
): Promise<Facts | undefined> {
	const lang = grammar(path);
	if (!lang || text.length > 1024 * 1024) return;
	const root = (await parseAsync(lang, text)).root();
	const parents = [-1],
		items: Occurrence[] = [];
	const native = family(path) === "native";
	const bindings = new Map<
		number,
		{ role: Occurrence["role"]; scope: number; owner?: string }
	>();
	const stack: [SgNode, number, string, string][] = [[root, 0, "", ""]];
	let count = 0;
	while (stack.length) {
		if (++count > 300000) return;
		if (count % 4096 === 0) await setImmediate();
		const entry = stack.pop();
		if (!entry) break;
		const [node, scope, owner, parent] = entry;
		const k = String(node.kind());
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
			const param =
				!native &&
				/^(parameters|formal_parameters|lambda_parameters)$/.test(parent);
			items.push({
				name: node.text(),
				line: start.line + 1,
				column: start.column + 1,
				scope,
				role: param
					? "local"
					: /^(call|call_expression)$/.test(parent)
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
	return { path, parents, items };
}
