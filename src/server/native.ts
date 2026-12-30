import { posix } from "node:path";
import { parse, type SgNode } from "@ast-grep/napi";
import { language } from "../coverage";
import type { Analysis, Analyzer, Definition, Snapshot } from "../index-model";
import { span } from "./parsers";
import { literalIncludes, normalize } from "./recovery";

function extract(source: string, grammar: "c" | "cpp") {
	const result: Analysis = { definitions: [], imports: [], errors: [] };
	function visit(n: SgNode, member = false) {
		const kind = n.kind();
		if (kind === "ERROR" || (!n.isNamed() && !n.text())) {
			result.errors.push(
				`Parser recovery at line ${span(n).line}, column ${span(n).column}`,
			);
			if (kind !== "ERROR") return;
		}
		function define(kind: Definition["kind"], name?: string) {
			if (name) result.definitions.push({ ...span(n), kind, name });
		}
		if (kind === "preproc_include") {
			const arg = n.field("path");
			const literal =
				arg &&
				["string_literal", "system_lib_string"].includes(String(arg.kind()));
			result.imports.push({
				...span(n),
				text: n.text().trimEnd(),
				module: literal ? arg.text().slice(1, -1) : undefined,
				names: [],
				system: arg?.kind() === "system_lib_string",
			});
		}
		if (
			kind === "class_specifier" ||
			kind === "struct_specifier" ||
			kind === "namespace_definition" ||
			kind === "enum_specifier" ||
			kind === "union_specifier"
		) {
			define(
				kind === "namespace_definition"
					? "namespace"
					: kind === "struct_specifier"
						? "struct"
						: kind === "enum_specifier"
							? "enum"
							: kind === "union_specifier"
								? "union"
								: "class",
				n.field("name")?.text(),
			);
			member = kind === "class_specifier" || kind === "struct_specifier";
		}
		if (
			kind === "function_definition" ||
			kind === "field_declaration" ||
			kind === "declaration"
		) {
			let d = n.field("declarator");
			while (d && d.kind() !== "function_declarator") d = d.field("declarator");
			const symbol = d?.field("declarator");
			if (symbol && symbol.kind() !== "parenthesized_declarator") {
				const name = symbol.text();
				define(member || name.includes("::") ? "method" : "function", name);
			}
		}
		for (const child of n.children()) visit(child, member);
	}
	visit(parse(grammar, source).root());
	return result;
}
export function nativeAnalyzer(annotations = new Set<string>()): Analyzer {
	return {
		analyze(source, path) {
			// A split extern "C" block crosses two preprocessor branches. Blank only
			// the paired linkage guards, preserving all source locations.
			if (/\.h$/i.test(path)) {
				source = source.replace(
					/(^[ \t]*#ifdef[ \t]+__cplusplus\s+extern\s+"C"\s*\{\s*#endif\b)([\s\S]*?)(^[ \t]*#ifdef[ \t]+__cplusplus\s+\}\s*#endif\b)/gm,
					(_, start: string, body: string, end: string) =>
						start.replace(/[^\r\n]/g, " ") +
						body +
						end.replace(/[^\r\n]/g, " "),
				);
			}
			const cuda = /\.cuh?$/i.test(path);
			const grammar = path.endsWith(".c") ? "c" : "cpp";
			const original = extract(source, grammar);
			let best = original;
			const recovery: string[] = [];
			if (original.errors.length) {
				const alternate = /\.h$/i.test(path);
				const adjusted = normalize(source, cuda, annotations);
				function attempt(input: string, lang: "c" | "cpp", label: string) {
					const candidate = extract(input, lang);
					if (
						candidate.errors.length < best.errors.length &&
						candidate.definitions.length >= best.definitions.length * 0.8
					) {
						best = candidate;
						recovery.splice(0, recovery.length, label);
					}
				}
				if (adjusted !== source)
					attempt(
						adjusted,
						grammar,
						cuda
							? "CUDA syntax normalization"
							: "Macro and attribute normalization",
					);
				if (alternate && best.errors.length) {
					attempt(source, "c", "C header grammar");
					if (best.errors.length && adjusted !== source)
						attempt(
							adjusted,
							"c",
							"C header grammar and annotation normalization",
						);
				}
				const byLine = new Map(original.imports.map((i) => [i.line, i]));
				for (const item of best.imports) byLine.set(item.line, item);
				for (const item of literalIncludes(source)) {
					if (!byLine.get(item.line)?.module) {
						byLine.set(item.line, item);
						if (!recovery.includes("Literal include recovery"))
							recovery.push("Literal include recovery");
					}
				}
				best.imports = [...byLine.values()].sort((a, b) => a.line - b.line);
				best.rawErrors = original.errors.length;
				if (recovery.length) best.recovery = recovery;
			}
			return best;
		},
	};
}
export const native = nativeAnalyzer();
export function resolveHeaders(
	repo: Snapshot,
	includeDirs: string[],
	commands = new Map<string, string[]>(),
) {
	const files = new Set(repo.files);
	const suffixes = new Map<string, string[]>();
	for (const p of files) {
		if (!isNative(p)) continue;
		const parts = p.split("/");
		for (let i = 0; i < parts.length; i++) {
			const suffix = parts.slice(i).join("/");
			const matches = suffixes.get(suffix) ?? [];
			matches.push(p);
			suffixes.set(suffix, matches);
		}
	}
	for (const [from, data] of Object.entries(repo.analysis)) {
		if (!isNative(from)) continue;
		for (const stmt of data.imports) {
			const spec = stmt.module?.replaceAll("\\", "/");
			const dirs = [
				...(stmt.system ? [] : [posix.dirname(from)]),
				...includeDirs,
				...(commands.get(from) ?? []),
				"include",
				".",
			];
			let target =
				spec &&
				!posix.isAbsolute(spec) &&
				dirs.map((dir) => posix.join(dir, spec)).find((p) => files.has(p));
			const matches =
				spec && !target && !stmt.system && !spec.startsWith(".")
					? suffixes.get(spec)
					: undefined;
			if (matches?.length === 1) target = matches[0];
			if (target)
				repo.sites.push({
					from,
					to: target,
					line: stmt.line,
					column: stmt.column,
					text: stmt.text,
					inferred: matches?.length === 1 || undefined,
				});
			else
				repo.issues.push({
					path: from,
					line: stmt.line,
					external: stmt.system,
					ambiguous: !!matches?.length,
					message: matches?.length
						? `Ambiguous include · ${spec}`
						: spec
							? `Unresolved include · ${spec}`
							: `Computed include · ${stmt.text}`,
				});
		}
	}
}
export function isNative(path: string) {
	const lang = language(path);
	return (
		lang === "CUDA" || lang === "C" || lang === "C++" || lang === "C/C++ header"
	);
}
