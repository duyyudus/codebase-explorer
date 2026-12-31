import { parseAsync, type SgNode } from "@ast-grep/napi";
import { family } from "../../symbols";
import { prepareNative } from "../analyzers/native";
import { span } from "../analyzers/parsers";
import { normalize } from "../analyzers/recovery";
import { grammar } from "../analyzers/syntax";
import { arity } from "../navigation/hints";
import { entryLines } from "./targets";

export type SymbolInfo = ReturnType<typeof span> & {
	name: string;
	owner?: string;
	kind: "type" | "method" | "function" | "prototype";
	signature: string;
	arity?: number;
	exported: boolean;
	internal: boolean;
};
function definition(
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
export async function extract(
	path: string,
	text: string,
	recovery: string[] = [],
) {
	const lang = recovery.some((x) => x.startsWith("C header grammar"))
		? "c"
		: grammar(path);
	if (!lang) throw Error("Unsupported grammar");
	let input = family(path) === "native" ? prepareNative(text, path) : text;
	if (recovery.some((x) => x.includes("normalization")))
		input = normalize(input, /\.cuh?$/i.test(path), new Set());
	const root = (await parseAsync(lang, input)).root();
	const symbols: SymbolInfo[] = [];
	const stack: [SgNode, string][] = [[root, ""]];
	while (stack.length) {
		const item = stack.pop();
		if (!item) break;
		const [node, owner] = item;
		const def = definition(node, owner, input);
		if (def) symbols.push(def);
		const scope = def
			? [def.owner, def.name].filter(Boolean).join("::")
			: node.kind() === "namespace_definition"
				? [owner, node.field("name")?.text()].filter(Boolean).join("::")
				: owner;
		const children = node.children();
		for (let j = children.length - 1; j >= 0; j--)
			if (children[j].isNamed() && !children[j].isLeaf())
				stack.push([children[j], scope]);
	}
	const entries =
		family(path) === "native"
			? symbols
					.filter(
						(s) =>
							s.kind === "function" && /^(main|wmain|WinMain)$/.test(s.name),
					)
					.map((s) => s.line)
			: entryLines(path, text);
	return { path, symbols, entries };
}
export type Unit = Awaited<ReturnType<typeof extract>>;
