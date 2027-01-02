import { posix } from "node:path";
import { readText } from "../indexing/source";

export type Target = {
	kind: "executable" | "library";
	name: string;
	path: string;
	line: number;
	entry?: string;
};
export function targets(path: string, text: string): Target[] {
	const out: Target[] = [];
	const add = (
		kind: Target["kind"],
		name: string,
		line: number,
		file?: string,
	) => {
		if (!name || name.includes("$")) return;
		const entry =
			file && posix.normalize(posix.join(posix.dirname(path), file));
		out.push({
			path,
			line,
			kind,
			name,
			entry: entry && !entry.startsWith("../") ? entry : undefined,
		});
	};
	if (path.endsWith("package.json")) {
		const pkg = JSON.parse(text);
		const field = (key: string) =>
			text.slice(0, text.indexOf(`"${key}"`)).split("\n").length;
		for (const key of ["main", "module"])
			if (typeof pkg[key] === "string")
				add("library", String(pkg.name || path), field(key), pkg[key]);
		for (const [name, command] of Object.entries(pkg.scripts ?? {})) {
			if (typeof command !== "string") continue;
			const file = command.match(
				/^(?:node|tsx|ts-node|bun)\s+["']?([\w./-]+\.[cm]?[jt]sx?)["']?(?:\s|$)/,
			)?.[1];
			if (file) add("executable", name, field("scripts"), file);
		}
		if (typeof pkg.bin === "string")
			add("executable", String(pkg.name || path), field("bin"), pkg.bin);
		else
			for (const [k, v] of Object.entries(pkg.bin ?? {}))
				if (typeof v === "string") add("executable", k, field("bin"), v);
	} else if (path.endsWith("pyproject.toml")) {
		let scripts = false;
		text.split("\n").forEach((line, i) => {
			if (line.trimStart().startsWith("["))
				scripts = /^\s*\[project\.scripts\]/.test(line);
			const m = line.match(/^\s*([\w.-]+)\s*=\s*["']([^"']+)/);
			if (scripts && m)
				add(
					"executable",
					m[1],
					i + 1,
					`${m[2].split(":")[0].replaceAll(".", "/")}.py`,
				);
		});
	} else {
		const vars = new Map<string, string>();
		const clean = text.replace(/#[^\n]*/g, "");
		for (const m of clean.matchAll(
			/^\s*(set|add_executable|add_library)\s*\(([^)]*)\)/gim,
		)) {
			const [key, ...args] = m[2].trim().replaceAll('"', "").split(/\s+/);
			if (m[1].toLowerCase() === "set") {
				vars.set(key, args[0] ?? "");
				continue;
			}
			if (args.includes("ALIAS") || args.includes("IMPORTED")) continue;
			const name = key.replace(/\$\{(\w+)\}/g, (x, k) => vars.get(k) ?? x);
			const files = args.filter(
				(x) => /\.(c|cpp|cc|cxx|cu)$/i.test(x) && !x.includes("$"),
			);
			const exe = m[1].toLowerCase() === "add_executable";
			add(
				exe ? "executable" : "library",
				name,
				clean.slice(0, m.index + m[0].indexOf(m[1])).split("\n").length,
				exe && files.length === 1 ? files[0] : undefined,
			);
		}
	}
	return out;
}
export async function manifests(root: string, files: string[]) {
	const indexed = new Set(files);
	const found: Target[] = [],
		skipped: string[] = [];
	for (const path of files)
		if (/(^|\/)(CMakeLists\.txt|package\.json|pyproject\.toml)$/.test(path)) {
			try {
				const raw = await readText(root, path, 2);
				found.push(...targets(path, raw));
				if (path.endsWith("package.json")) {
					const pkg = JSON.parse(raw);
					const entry = posix.join(posix.dirname(path), "index.js");
					if (
						pkg &&
						typeof pkg.name === "string" &&
						!pkg.main &&
						!pkg.exports &&
						indexed.has(entry)
					) {
						found.push({
							path,
							entry,
							kind: "library",
							name: pkg.name,
							line: 1,
						});
					}
				}
			} catch {
				skipped.push(path);
			}
		}
	return { targets: found, skipped };
}

export function entryLines(path: string, text: string) {
	const lines: number[] = [];
	const pattern = /^if\s+__name__\s*==\s*["']__main__["']\s*:/gm;
	if (path.endsWith(".py"))
		for (const m of text.matchAll(pattern))
			lines.push(text.slice(0, m.index).split("\n").length);
	if (/(^|\/)__main__\.py$/.test(path) && !lines.length) lines.push(1);
	return lines;
}
