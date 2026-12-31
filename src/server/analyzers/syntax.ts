import "./parsers";
import { setImmediate } from "node:timers/promises";
import { Lang, parseAsync, type SgNode } from "@ast-grep/napi";
import { language } from "../../coverage";
import { type Style, type SyntaxLines, syntaxLimit } from "../../syntax";

export function grammar(path: string) {
	switch (language(path)) {
		case "Python":
			return "python";
		case "JavaScript":
			return Lang.JavaScript;
		case "TypeScript":
			return /\.tsx$/i.test(path) ? Lang.Tsx : Lang.TypeScript;
		case "C":
			return "c";
		case "CUDA":
		case "C/C++ header":
		case "C++":
			return "cpp";
	}
}

function style(node: SgNode, kind: string, parent: string): Style | undefined {
	if (kind === "comment") return "comment";
	if (
		/^(string_literal|raw_string_literal|char_literal|system_lib_string|regex|string_fragment|string_content|string_start|string_end|escape_sequence)$/.test(
			kind,
		)
	)
		return "string";
	if (/^(number_literal|integer|float|number)$/.test(kind)) return "number";
	if (
		/^(type_identifier|primitive_type|namespace_identifier|predefined_type|sized_type_specifier)$/.test(
			kind,
		)
	)
		return "typeName";
	if (
		/^(identifier|field_identifier|property_identifier|private_property_identifier|shorthand_property_identifier|shorthand_property_identifier_pattern)$/.test(
			kind,
		)
	) {
		if (
			/^(function_definition|function_declaration|function_declarator|call|call_expression|method_definition|template_function)$/.test(
				parent,
			)
		)
			return "callable";
		if (
			/^(class_definition|class_declaration|interface_declaration)$/.test(
				parent,
			)
		)
			return "typeName";
		return kind === "identifier" ? "identifier" : "property";
	}
	if (/^(auto|true|false|null|nullptr|none|this|super|undefined)$/.test(kind))
		return "keyword";
	if (!node.isNamed() && /^(#?[_a-zA-Z]\w*)$/.test(kind)) return "keyword";
}

export async function syntax(
	path: string,
	source: string,
	cancelled = () => false,
) {
	const lang = grammar(path);
	if (!lang || source.length > syntaxLimit) return;
	const root = (await parseAsync(lang, source)).root();
	const lines = source.split(/\r?\n/);
	const result: SyntaxLines = [];
	let count = 0;
	function emit(
		start: number,
		column: number,
		end: number,
		last: number,
		kind: Style,
	) {
		for (let row = start; row <= end; row++) {
			const a = row === start ? column : 0,
				b = row === end ? last : lines[row].length;
			if (a < b) {
				const rowTokens = result[row] ?? [];
				result[row] = rowTokens;
				const prev = rowTokens.at(-1);
				if (kind === "string" && prev?.[2] === kind && prev[1] === a)
					prev[1] = b;
				else rowTokens.push([a, b, kind]);
			}
		}
	}
	const stack: [SgNode, string][] = [[root, ""]];
	while (stack.length) {
		if (++count > 200000) return;
		if (count % 2048 === 0) {
			await setImmediate();
			if (cancelled()) return;
		}
		const entry = stack.pop();
		if (!entry) break;
		const [node, parent] = entry;
		const kind = String(node.kind());
		const token = style(node, kind, parent);
		if (token) {
			const { start, end } = node.range();
			emit(start.line, start.column, end.line, end.column, token);
			continue;
		}
		if (node.isLeaf()) {
			if (parent === "template_string" || parent === "string") {
				const { start, end } = node.range();
				emit(start.line, start.column, end.line, end.column, "string");
			}
			continue;
		}
		const children = node.children();
		for (let i = children.length - 1; i >= 0; i--)
			stack.push([children[i], kind]);
	}
	return result;
}
