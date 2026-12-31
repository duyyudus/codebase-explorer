import { language } from "./coverage";
import type { Snapshot } from "./index-model";
import type { Confidence } from "./navigation";

export function family(path: string) {
	const lang = language(path);
	return lang === "Python"
		? "python"
		: lang === "JavaScript" || lang === "TypeScript"
			? "web"
			: "native";
}

export const identifier = /[$_\p{ID_Start}][$\p{ID_Continue}]*/gu;

// Keep line breaks and UTF-16 offsets intact for the virtual source viewer.
export function codeOnly(text: string, path: string, styled = false) {
	const quoted = /"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'/;
	const python = /#[^\n]*|"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)/;
	const cStyle = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/;
	const template = /\x60(?:\\[\s\S]|[^\x60\\])*\x60/;
	const mode = family(path);
	const parts =
		mode === "python"
			? [python, quoted]
			: mode === "web"
				? [cStyle, quoted, template]
				: [cStyle, quoted];
	return text.replace(
		new RegExp(parts.map((p) => p.source).join("|"), "g"),
		(s) => {
			const comment = mode === "python" ? s.startsWith("#") : s.startsWith("/");
			return s.replace(
				/[^\r\n]/g,
				styled ? (comment ? "\uE000" : "\uE001") : " ",
			);
		},
	);
}

export function definitions(repo: Snapshot, file: string) {
	const mode = family(file);
	const imports = new Set(
		repo.sites.filter((s) => s.from === file).map((s) => s.to),
	);
	const rank = (p: string) => (p === file ? 0 : imports.has(p) ? 1 : 2);
	const names = new Map<
		string,
		{ path: string; column: number; line: number; kind: string }[]
	>();
	for (const path of Object.keys(repo.analysis)
		.filter((p) => family(p) === mode)
		.sort((a, b) => rank(a) - rank(b))) {
		for (const d of repo.analysis[path].definitions) {
			const name = d.name.split(/::|\./).at(-1) ?? d.name;
			const group = names.get(name) ?? [];
			group.push({ path, column: d.column, line: d.line, kind: d.kind });
			names.set(name, group);
		}
	}
	return names;
}
export type ReferenceResult = {
	hits: { path: string; line: number; confidence: Confidence }[];
	skipped: number;
	truncated: boolean;
};
