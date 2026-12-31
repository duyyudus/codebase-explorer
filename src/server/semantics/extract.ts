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
export type Call = {
	caller: number | null;
	argument?: string;
	name: string;
	receiver?: string;
	arity?: number;
	line: number;
	column: number;
};
// Traverse only declaration and call nodes across the native boundary.
function relevant(root: SgNode, lang: string) {
	const native = [
		"function_definition",
		"struct_specifier",
		"declaration",
		"field_declaration",
		"call_expression",
	];
	const web = [
		"import_specifier",
		"namespace_import",
		"class_declaration",
		"function_declaration",
		"generator_function_declaration",
		"method_definition",
		"arrow_function",
		"function_expression",
		"call_expression",
	];
	const kinds =
		lang === "python"
			? [
					"class_definition",
					"function_definition",
					"lambda",
					"call",
					"import_statement",
					"import_from_statement",
				]
			: lang === "c"
				? native
				: lang === "cpp"
					? [
							...native,
							"class_specifier",
							"namespace_definition",
							"lambda_expression",
						]
					: lang === "JavaScript"
						? web
						: [
								...web,
								"method_signature",
								"function_signature",
								"interface_declaration",
							];
	return root.findAll({ rule: { any: kinds.map((kind) => ({ kind })) } });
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
	const calls: Call[] = [];
	const stack: { end: number; owner: string; caller: number | null }[] = [];
	const bindings: { name: string; original: string; line: number }[] = [];
	const fields: { owner: string; name: string; type: string }[] = [];
	for (const node of relevant(root, lang)) {
		const { start, end } = node.range();
		while (stack.length && (stack.at(-1)?.end ?? 0) <= start.index) stack.pop();
		const { owner, caller } = stack.at(-1) ?? { owner: "", caller: null };
		const kind = String(node.kind());
		if (kind === "import_specifier" || kind === "namespace_import") {
			const line = node
				.ancestors()
				.find((n) => n.kind() === "import_statement")
				?.range().start.line;
			const original = node.field("name")?.text() ?? "*";
			const name =
				node.field("alias")?.text() ??
				(kind === "namespace_import"
					? node.children().at(-1)?.text()
					: original);
			if (line !== undefined && name)
				bindings.push({ line: line + 1, name, original });
		}
		if (kind === "import_statement" || kind === "import_from_statement") {
			for (const child of node.children()) {
				if (
					child.id() === node.field("module_name")?.id() ||
					!["aliased_import", "dotted_name"].includes(String(child.kind()))
				)
					continue;
				const original = child.field("name")?.text() ?? child.text();
				bindings.push({
					name: child.field("alias")?.text() ?? original,
					original: kind === "import_statement" ? "*" : original,
					line: start.line + 1,
				});
			}
		}
		if (owner && node.kind() === "field_declaration") {
			const type = node.field("type")?.text();
			const name = node
				.field("declarator")
				?.text()
				.match(/^[*& ]*(\w+)$/)?.[1];
			if (type && name) fields.push({ owner, name, type });
		}
		if (node.kind() === "call" || node.kind() === "call_expression") {
			const fn = node.field("function");
			if (fn) {
				const raw = fn.text();
				const match = raw.match(/^(?:(.+)(?:->|::|\.))?([\w$]+)$/);
				const { line, column } = span(fn);
				calls.push({
					caller,
					name: match?.[2] ?? raw.slice(0, 100),
					receiver: match?.[1]?.slice(-100),
					line,
					column,
					arity: arity(node.field("arguments")),
					argument: node
						.field("arguments")
						?.text()
						.match(/^\(\s*\*?(\w+)\s*\)$/)?.[1],
				});
			}
		}
		const def = definition(node, owner, input);
		if (def) symbols.push(def);
		const scope = def
			? [def.owner, def.name].filter(Boolean).join("::")
			: node.kind() === "namespace_definition"
				? [owner, node.field("name")?.text()].filter(Boolean).join("::")
				: owner;
		const anonymous =
			/^(lambda|lambda_expression|arrow_function|function_expression)$/.test(
				String(node.kind()),
			);
		if (def || anonymous || scope !== owner)
			stack.push({
				end: end.index,
				owner: scope,
				caller:
					def && def.kind !== "type"
						? symbols.length - 1
						: anonymous
							? null
							: caller,
			});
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
	return { path, symbols, entries, calls, fields, bindings };
}
export type Unit = Awaited<ReturnType<typeof extract>>;
