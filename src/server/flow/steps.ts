import { parseAsync, type SgNode } from "@ast-grep/napi";
import type { Flow, Link, Origin, Step } from "../../flow";
import type { Analysis } from "../../index-model";
import { family } from "../../symbols";
import { prepareNative } from "../analyzers/native";
import { normalize } from "../analyzers/recovery";
import { grammar } from "../analyzers/syntax";

const fn =
	/^(function_definition|function_declaration|function_expression|method_definition|lambda_expression|arrow_function|generator_function_declaration|lambda)$/;
const loop =
	/^(for_statement|for_range_loop|for_in_statement|while_statement|do_statement)$/;
const branch =
	/^(if_statement|elif_clause|else_clause|switch_statement|switch_case|case_statement|catch_clause|except_clause|match_statement|case_clause)$/;
const exit =
	/^(return_statement|break_statement|continue_statement|raise_statement|throw_statement|yield)$/;
const update =
	/^(assignment|augmented_assignment|assignment_expression|augmented_assignment_expression|variable_declarator|init_declarator|update_expression)$/;
const short = (s: string) => s.trim().replace(/\s+/g, " ").slice(0, 260);
const text = (n: SgNode | null | undefined) => (n ? short(n.text()) : "");
function result(node: SgNode) {
	for (const parent of node.ancestors()) {
		const k = String(parent.kind());
		if (fn.test(k)) break;
		if (k === "call" || k === "call_expression")
			return `Argument to ${text(parent.field("function"))}`;
		if (update.test(k))
			return text(
				parent.field("left") ??
					parent.field("name") ??
					parent.field("declarator"),
			);
		if (k === "return_statement") return "Returned to caller";
		if (branch.test(k) || loop.test(k)) return "Control expression";
		if (k === "expression_statement") break;
	}
	return "";
}
export async function steps(
	origin: Origin,
	analysis: Analysis,
	source: string,
	links: Map<string, Link>,
): Promise<Flow> {
	const { path, symbol } = origin,
		def = analysis.definitions[symbol];
	const lang = analysis.recovery?.some((s) => s.startsWith("C header grammar"))
		? "c"
		: grammar(path);
	if (!lang || !def || !["function", "method"].includes(def.kind))
		throw Error("Unsupported function");
	let input = family(path) === "native" ? prepareNative(source, path) : source;
	if (analysis.recovery?.some((s) => s.includes("normalization")))
		input = normalize(input, /\.cuh?$/.test(path), new Set());
	const root = (await parseAsync(lang, input)).root();
	const lines = source.split(/\r?\n/);
	const out: Step[] = [];
	let partial = !!analysis.errors.length;
	function walk(n: SgNode, guards: Step["guards"], inside: boolean) {
		const { start, end } = n.range(),
			line = start.line + 1,
			column = start.column + 1;
		if (end.line + 1 < def.line || line > def.endLine) return;
		const k = String(n.kind());
		const callback =
			inside &&
			/^(lambda|lambda_expression|arrow_function|function_expression)$/.test(k);
		if (fn.test(k) && !callback) {
			if (inside) return;
			if (
				line < def.line ||
				end.line + 1 > def.endLine ||
				(line === def.line && column < def.column) ||
				(end.line + 1 === def.endLine && end.column + 1 > def.endColumn)
			) {
				for (const c of n.children()) if (c.isNamed()) walk(c, guards, false);
				return;
			}
			inside = true;
		}
		if (out.length >= 1500) {
			partial = true;
			return;
		}
		const call = k === "call" || k === "call_expression";
		const kind: Step["kind"] | undefined = callback
			? "Callback"
			: call
				? "Call"
				: loop.test(k)
					? "Loop"
					: branch.test(k)
						? "Branch"
						: exit.test(k)
							? "Exit"
							: update.test(k)
								? "Update"
								: undefined;
		if (inside && kind) {
			const raw = lines[line - 1]?.trim().slice(0, 320) ?? "";
			const callee = n.field("function");
			const name = call
				? text(callee) || "Call"
				: k.replace(/_(statement|clause|expression)$/, "").replaceAll("_", " ");
			const left = n.field("left") ?? n.field("name") ?? n.field("declarator");
			const right = n.field("right") ?? n.field("value");
			const pos = callee?.range().start ?? start;
			const link = call
				? links.get(`${pos.line + 1}:${pos.column + 1}`)
				: undefined;
			const input = call
				? text(n.field("arguments"))
				: kind === "Update"
					? text(right)
					: kind === "Exit"
						? text(n.children().find((c) => c.isNamed()))
						: text(
								n.field("condition") ?? n.field("value") ?? n.field("right"),
							);
			const output = call
				? result(n)
				: kind === "Update"
					? text(left)
					: kind === "Exit" && k === "return_statement"
						? "Returned to caller"
						: "";
			if (
				kind !== "Update" ||
				!right ||
				!["call", "call_expression"].includes(String(right.kind()))
			)
				out.push({
					kind,
					name,
					line,
					column,
					source: raw,
					input,
					output,
					guards,
					link,
				});
			if (kind === "Loop" || kind === "Branch" || kind === "Callback")
				guards = [
					...guards,
					{ line, text: callback ? `Callback · ${raw}` : raw },
				];
		}
		for (const c of n.children()) if (c.isNamed()) walk(c, guards, inside);
	}
	walk(root, [], false);
	return { origin, owner: def.name, line: def.line, steps: out, partial };
}
