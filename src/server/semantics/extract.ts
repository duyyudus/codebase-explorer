import { parseAsync, type SgNode } from "@ast-grep/napi";
import { family } from "../../symbols";
import { prepareNative } from "../analyzers/native";
import { span } from "../analyzers/parsers";
import { normalize } from "../analyzers/recovery";
import { grammar } from "../analyzers/syntax";
import { arity } from "../navigation/hints";
import { definition, parameterShape, type SymbolInfo } from "./definitions";
import { receiverFacts } from "./receiver-facts";
import { entryLines } from "./targets";

export type { SymbolInfo } from "./definitions";
export type Call = {
	shadowed?: boolean;
	closure?: number;
	literal?: number;
	bound?: boolean;
	receiverType?: string | null;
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
		"compound_statement",
		"parameter_declaration",
		"preproc_function_def",
		"preproc_def",
		"preproc_call",
		"for_statement",
		"call_expression",
	];
	const web = [
		"import_specifier",
		"namespace_import",
		"variable_declarator",
		"statement_block",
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
					"typed_parameter",
					"assignment",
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
								"required_parameter",
								"optional_parameter",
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
	const locals = new Map<number, Set<string>>();
	const stack: { end: number; owner: string; caller: number | null }[] = [];
	const bindings: { name: string; original: string; line: number }[] = [];
	const masked = new Set<string>();
	const types = receiverFacts(),
		macros: { name: string; line: number; alias?: string; undef?: boolean }[] =
			[];
	const fields: { owner: string; name: string; type: string }[] = [];
	for (const node of relevant(root, lang)) {
		const { start, end } = node.range();
		while (stack.length && (stack.at(-1)?.end ?? 0) <= start.index) stack.pop();
		const { owner, caller } = stack.at(-1) ?? { owner: "", caller: null };
		const kind = String(node.kind());
		if (lang !== "cpp" && lang !== "c") {
			if (kind === "variable_declarator" || kind === "assignment") {
				const id = node.field("name") ?? node.field("left");
				if (id?.kind() === "identifier") masked.add(id.text());
			}
			if (
				/^(function_definition|function_declaration|method_definition|arrow_function|function_expression|lambda)$/.test(
					kind,
				)
			) {
				const params = node.field("parameters");
				const single = node.field("parameter");
				if (single) masked.add(single.text());
				for (const p of params?.children() ?? []) {
					if (!p.isNamed()) continue;
					const id =
						p.field("name") ??
						p.field("pattern") ??
						(p.kind() === "identifier" ? p : p.children()[0]);
					if (id?.kind() === "identifier") masked.add(id.text());
				}
			}
		}
		if (kind === "preproc_def" || kind === "preproc_call") {
			const name = node.field("name")?.text();
			const value = node.field("value")?.text().trim();
			const undef =
				kind === "preproc_call" && node.text().match(/^#\s*undef\s+(\w+)/)?.[1];
			if (undef)
				macros.push({ name: undef, line: start.line + 1, undef: true });
			else if (name && value && /^\w+$/.test(value))
				macros.push({ name, alias: value, line: start.line + 1 });
			continue;
		}
		if (
			kind === "lambda_expression" &&
			caller !== null &&
			node.parent()?.kind() === "init_declarator"
		) {
			const id = node.parent()?.field("declarator");
			const body = node.field("body");
			if (id?.kind() === "identifier" && body) {
				const name = id.text();
				types.closure(name, start.index, symbols.length);
				symbols.push({
					...span(node),
					name,
					owner,
					kind: "function",
					lambda: true,
					internal: true,
					exported: false,
					signature: input
						.slice(id.range().start.index, body.range().start.index)
						.trim()
						.slice(0, 512),
					parameters: parameterShape(
						node.field("declarator")?.field("parameters"),
					),
				});
			}
		}
		if (kind === "preproc_function_def") {
			const name = node.field("name")?.text();
			if (name) macros.push({ name, line: start.line + 1 });
			continue;
		}
		if (
			kind === "compound_statement" ||
			kind === "statement_block" ||
			kind === "for_statement"
		) {
			stack.push({ end: end.index, owner, caller });
			continue;
		}
		if (
			/^(parameter_declaration|declaration|variable_declarator|typed_parameter|assignment|required_parameter|optional_parameter)$/.test(
				kind,
			) &&
			(caller !== null ||
				((kind === "parameter_declaration" || kind === "declaration") &&
					stack.some((entry) => entry.caller !== null)))
		)
			types.record(node, kind, stack.at(-1)?.end ?? end.index, start.index);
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
		if (caller !== null && kind === "declaration") {
			const names = locals.get(caller) ?? new Set<string>();
			for (const child of node.children()) {
				if (!child.isNamed()) continue;
				let d: SgNode | null = child;
				while (d?.field("declarator")) d = d.field("declarator");
				if (d?.kind() === "identifier") names.add(d.text());
			}
			locals.set(caller, names);
		}
		if (node.kind() === "call" || node.kind() === "call_expression") {
			const fn = node.field("function");
			if (fn) {
				const raw = fn.text();
				const match = raw.match(/^(?:(.+)(?:->|::|\.))?([\w$]+)$/);
				const { line, column } = span(fn);
				const args = node.field("arguments");
				const plain = !match?.[1];
				const hasString = lang === "cpp" && plain && args?.text().includes('"');
				const literal = hasString
					? args
							?.children()
							.filter((n) => n.isNamed() && n.kind() !== "comment")
							.findIndex((n) => n.kind() === "string_literal")
					: undefined;
				calls.push({
					literal: literal !== undefined && literal >= 0 ? literal : undefined,
					closure: plain ? types.closure(raw, start.index) : undefined,
					bound:
						(plain && types.lookup(raw, start.index) !== undefined) ||
						undefined,
					receiverType: match?.[1]
						? types.lookup(match[1], start.index)
						: undefined,
					shadowed:
						(caller !== null && locals.get(caller)?.has(raw)) || undefined,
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
		if (def) {
			if (lang === "cpp" && def.name === "operator()") {
				let d = node.field("declarator");
				while (d && d.kind() !== "function_declarator")
					d = d.field("declarator");
				def.parameters = parameterShape(d?.field("parameters"));
			}
			symbols.push(def);
		}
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
	return {
		path,
		symbols,
		entries,
		calls,
		fields,
		bindings,
		macros,
		masked: [...masked],
	};
}
export type Unit = Awaited<ReturnType<typeof extract>>;
