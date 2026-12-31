import type { SgNode } from "@ast-grep/napi";
import { span } from "../analyzers/parsers";
import { arity } from "../navigation/hints";
export type SymbolInfo = ReturnType<typeof span> & {
	name: string;
	owner?: string;
	kind: "type" | "method" | "function" | "prototype";
	signature: string;
	arity?: number;
	exported: boolean;
	internal: boolean;
	lambda?: boolean;
	parameters?: { min: number; max: number; kind: string[] };
};
export function definition(
	node: SgNode,
	owner: string,
	input: string,
): SymbolInfo | undefined {
	const kind = String(node.kind());
	const type =
		/^(class_definition|class_declaration|class_specifier|struct_specifier|interface_declaration)$/.test(
			kind,
		);
	const prototype =
		/^(declaration|field_declaration|method_signature|function_signature)$/.test(
			kind,
		);
	const assigned =
		/^(arrow_function|function_expression)$/.test(kind) &&
		node.parent()?.kind() === "variable_declarator";
	if (
		!type &&
		!prototype &&
		!assigned &&
		!/^(function_definition|function_declaration|method_definition|generator_function_declaration)$/.test(
			kind,
		)
	)
		return;
	let d = node.field("declarator");
	while (d && d.kind() !== "function_declarator") d = d.field("declarator");
	const id = assigned
		? node.parent()?.field("name")
		: (node.field("name") ?? d?.field("declarator"));
	if (!id || id.kind() === "parenthesized_declarator") return;
	const parts = id.text().split("::");
	const name = parts.pop();
	if (!name) return;
	const scope = [owner, ...parts].filter(Boolean).join("::");
	const start = assigned ? (node.parent() ?? node) : node;
	const end = node.field("body")?.range().start.index ?? node.range().end.index;
	const signature = input
		.slice(start.range().start.index, end)
		.trim()
		.replace(/\s+/g, " ")
		.slice(0, 512);
	const parent = start.parent();
	return {
		...span(start),
		name,
		owner: scope || undefined,
		kind: type
			? "type"
			: prototype
				? "prototype"
				: scope
					? "method"
					: "function",
		signature,
		arity: arity(node.field("parameters") ?? d?.field("parameters")),
		exported:
			parent?.kind() === "export_statement" ||
			parent?.parent()?.kind() === "export_statement",
		internal: /^static\b/.test(signature),
	};
}

export function parameterShape(list?: SgNode | null) {
	if (!list || list.text().includes("...")) return;
	const params = list
		.children()
		.filter((p) => p.isNamed() && p.kind() !== "comment");
	if (
		params.some(
			(p) =>
				!["parameter_declaration", "optional_parameter_declaration"].includes(
					String(p.kind()),
				),
		)
	)
		return;
	const kind = params.map((p) => {
		const text = p.text();
		if (/^const\s+char\s*\*/.test(text)) return "cstring";
		if (
			/^(?:unsigned\s+)?(?:int|long|short|size_t|u?int\d+_t)\b/.test(text) &&
			!text.includes("*")
		)
			return "integer";
		return "other";
	});
	return {
		min: params.filter((p) => p.kind() !== "optional_parameter_declaration")
			.length,
		max: params.length,
		kind,
	};
}
