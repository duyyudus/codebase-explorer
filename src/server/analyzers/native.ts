import { posix } from "node:path";
import { parse, type SgNode } from "@ast-grep/napi";
import { language } from "../../coverage";
import type {
	Analysis,
	Analyzer,
	Definition,
	Snapshot,
} from "../../index-model";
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
export type PassTiming = {
	path: string;
	pass: string;
	start: number;
	ms: number;
	cpuMs: number;
	errors?: number;
	definitions?: number;
};

export type NativePass = { grammar: "c" | "cpp"; label: string };
type Trace = (event: PassTiming) => void;
export function prepareNative(source: string, path: string) {
	// A split extern "C" block crosses two preprocessor branches. Blank only
	// the paired linkage guards, preserving all source locations.
	if (/\.h$/i.test(path)) {
		source = source.replace(
			/(^[ \t]*#ifdef[ \t]+__cplusplus\s+extern\s+"C"\s*\{\s*#endif\b)([\s\S]*?)(^[ \t]*#ifdef[ \t]+__cplusplus\s+\}\s*#endif\b)/gm,
			(_, start: string, body: string, end: string) =>
				start.replace(/[^\r\n]/g, " ") + body + end.replace(/[^\r\n]/g, " "),
		);
	}
	return source;
}
function timer(path: string, trace?: Trace) {
	return function timed<T extends Analysis | string | unknown[]>(
		pass: string,
		run: () => T,
	): T {
		if (!trace) return run();
		const start = performance.now(),
			cpu = process.cpuUsage();
		const result = run();
		const elapsed = performance.now() - start;
		const { user, system } = process.cpuUsage(cpu);
		const value: Analysis | string | unknown[] = result;
		const parsed =
			typeof value !== "string" && !Array.isArray(value) ? value : undefined;
		trace({
			path,
			pass,
			start: performance.timeOrigin + start,
			ms: elapsed,
			cpuMs: (user + system) / 1000,
			errors: parsed?.errors.length,
			definitions: parsed?.definitions.length,
		});
		return result;
	};
}
export function parsePass(
	source: string,
	path: string,
	pass: NativePass,
	trace?: Trace,
) {
	return timer(path, trace)(pass.label, () => extract(source, pass.grammar));
}

// Both schedulers use the same candidate order, acceptance tests and merge.
export function recoveryPlan(
	source: string,
	path: string,
	original: Analysis,
	annotations: Set<string>,
	trace?: Trace,
) {
	const timed = timer(path, trace);
	const cuda = /\.cuh?$/i.test(path);
	const adjusted = timed("Normalize", () =>
		normalize(source, cuda, annotations),
	);
	const candidates: (NativePass & { input: string })[] = [];
	if (adjusted !== source)
		candidates.push({
			input: adjusted,
			grammar: path.endsWith(".c") ? "c" : "cpp",
			label: cuda
				? "CUDA syntax normalization"
				: "Macro and attribute normalization",
		});
	if (/\.h$/i.test(path)) {
		candidates.push({ input: source, grammar: "c", label: "C header grammar" });
		if (adjusted !== source)
			candidates.push({
				input: adjusted,
				grammar: "c",
				label: "C header grammar and annotation normalization",
			});
	}
	let best = original;
	const recovery: string[] = [];
	function accept(candidate: Analysis, label: string) {
		if (
			candidate.errors.length < best.errors.length &&
			candidate.definitions.length >= best.definitions.length * 0.8
		) {
			best = candidate;
			recovery.splice(0, recovery.length, label);
		}
		return best.errors.length === 0;
	}
	function finish() {
		const byLine = new Map(original.imports.map((i) => [i.line, i]));
		for (const item of best.imports) byLine.set(item.line, item);
		for (const item of timed("Literal includes", () =>
			literalIncludes(source),
		)) {
			if (!byLine.get(item.line)?.module) {
				byLine.set(item.line, item);
				if (!recovery.includes("Literal include recovery"))
					recovery.push("Literal include recovery");
			}
		}
		best.imports = [...byLine.values()].sort((a, b) => a.line - b.line);
		best.rawErrors = original.errors.length;
		if (recovery.length) best.recovery = recovery;
		return best;
	}
	return { candidates, accept, finish };
}
export function nativeAnalyzer(
	annotations = new Set<string>(),
	trace?: Trace,
): Analyzer {
	return {
		analyze(source, path) {
			source = prepareNative(source, path);
			const grammar = path.endsWith(".c") ? "c" : "cpp";
			const original = parsePass(
				source,
				path,
				{ grammar, label: `Original ${grammar}` },
				trace,
			);
			if (!original.errors.length) return original;
			const plan = recoveryPlan(source, path, original, annotations, trace);
			for (const candidate of plan.candidates) {
				if (
					plan.accept(
						parsePass(candidate.input, path, candidate, trace),
						candidate.label,
					)
				)
					break;
			}
			return plan.finish();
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
