import type { ImportStatement } from "../../index-model";

// Keep line/column offsets stable and never turn text in comments or strings into directives.
const tokens =
	/\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*(?:\\\r?\n[^\n]*)*|R"([^\s()\\]{0,16})\([\s\S]*?\)\1"|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'/g;
const blank = (text: string) => text.replace(/[^\r\n]/g, " ");
export function literalIncludes(source: string) {
	const results: ImportStatement[] = [];
	const lines = source.split(/\r?\n/);
	const masked = source.replace(tokens, (t) =>
		t.startsWith("/") ? blank(t) : t.replace(/[^\r\n]/g, "@"),
	);
	let continued = false;
	for (const [i, line] of masked.split(/\r?\n/).entries()) {
		const match = !continued && /^[ \t]*#[ \t]*include\b/.exec(line);
		continued = line.endsWith("\\");
		if (!match) continue;
		const raw = lines[i],
			start = line.indexOf("#");
		const literal = /^\s*(?:"([^"]+)"|<([^>]+)>)/.exec(
			raw.slice(match[0].length),
		);
		if (literal)
			results.push({
				line: i + 1,
				endLine: i + 1,
				column: start + 1,
				endColumn: raw.length + 1,
				text: raw.slice(start),
				module: literal[1] ?? literal[2],
				names: [],
				system: !!literal[2],
			});
	}
	return results;
}
export function normalize(
	source: string,
	cuda: boolean,
	annotations: Set<string>,
) {
	const masked = source.replace(tokens, (t) => t.replace(/[^\r\n]/g, "@"));
	const lines = source.split("\n");
	let continued = false;
	for (const [i, line] of masked.split("\n").entries()) {
		const directive: boolean = continued || /^\s*#/.test(line);
		continued = directive && /\\\r?$/.test(line);
		if (directive) continue;
		const erase = (index: number, length: number) => {
			const raw = lines[i];
			lines[i] =
				raw.slice(0, index) + " ".repeat(length) + raw.slice(index + length);
		};
		for (const token of line.matchAll(/\b[A-Za-z_]\w*\b/g)) {
			const name = token[0];
			if (
				annotations.has(name) ||
				(/^(?:[A-Z][A-Z0-9]*_)+(?:API|EXPORT|IMPORT|RESTRICT|NOINLINE|INLINE|FORCEINLINE|UNUSED|NODISCARD)$/.test(
					name,
				) &&
					!/^\s*\(/.test(line.slice(token.index + name.length))) ||
				(cuda &&
					/^__(?:device|host|global|shared|constant|managed|forceinline|noinline|restrict)__$/.test(
						name,
					))
			)
				erase(token.index, name.length);
			if (
				/^PRI[diouxX](?:8|16|32|64|PTR|MAX)$/.test(name) &&
				/@\s*$/.test(line.slice(0, token.index))
			)
				erase(token.index, name.length);
			if (
				name === "__attribute__" ||
				name === "__declspec" ||
				(cuda && name === "__launch_bounds__")
			) {
				const start = token.index + name.length;
				if (!/^\s*\(/.test(line.slice(start))) continue;
				let depth = 0;
				for (let j = start; j < line.length; j++) {
					if (line[j] === "(") depth++;
					if (line[j] === ")" && --depth === 0) {
						erase(token.index, j - token.index + 1);
						break;
					}
				}
			}
		}
		// Macro arguments are tokens, not necessarily expressions. Preserve the call
		// and its positions while adapting type arguments and comma expressions.
		for (const call of line.matchAll(
			/\b[A-Z][A-Z0-9_]+\s*\(\s*(int|float|double|bool|size_t|u?int(?:8|16|32|64)_t)(?=\s*,)/g,
		)) {
			const at = call.index + call[0].length - call[1].length;
			lines[i] =
				lines[i].slice(0, at) +
				"x".repeat(call[1].length) +
				lines[i].slice(at + call[1].length);
		}
		const wrapped = /^\s*[A-Z][A-Z0-9_]+\s*\(\((.+,\s*\w+)\)\)\s*;/.exec(line);
		if (wrapped) {
			const at = line.indexOf("((") + 1;
			erase(at, 1);
			erase(at + wrapped[1].length + 1, 1);
		}
		if (cuda)
			for (const launch of line.matchAll(/<<<[^;\n]*?>>>\s*(?=\()/g))
				erase(launch.index, launch[0].length);
	}
	return lines.join("\n");
}
