import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import type { Issue } from "../../index-model";

// Treat compilation records only as data. Never invoke the compiler, shell or response files.
export function compilePaths(
	root: string,
	database: string,
	text: string,
	issues: Issue[],
) {
	const map = new Map<string, string[]>();
	const records: unknown = JSON.parse(text);
	if (!Array.isArray(records)) throw Error("Invalid compilation database");
	function local(dir: string, value: string) {
		const rel = relative(root, resolve(dir, value));
		if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel))
			return undefined;
		return rel.split(sep).join("/") || ".";
	}
	for (const entry of records) {
		if (
			!entry ||
			typeof entry.file !== "string" ||
			typeof entry.directory !== "string"
		)
			continue;
		const dir = resolve(root, dirname(database), entry.directory);
		const file = local(dir, entry.file);
		if (!file) continue;
		const args: string[] = Array.isArray(entry.arguments)
			? entry.arguments
			: typeof entry.command === "string"
				? (entry.command.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? []).map(
						(a: string) => a.replace(/["']/g, ""),
					)
				: [];
		const dirs: string[] = [],
			system: string[] = [];
		for (let i = 0; i < args.length; i++) {
			const match = /^(-isystem|-I|\/external:I|\/I)(.*)$/.exec(args[i]);
			if (!match) continue;
			const value = match[2] || args[++i];
			if (typeof value !== "string" || !value) continue;
			const path = local(dir, value);
			if (path)
				(match[1].endsWith("system") || match[1].includes("external")
					? system
					: dirs
				).push(path);
		}
		const paths = [...new Set([...dirs, ...system])];
		if (!map.has(file)) map.set(file, paths);
		else if (JSON.stringify(map.get(file)) !== JSON.stringify(paths))
			issues.push({
				path: file,
				message:
					"Multiple compile configurations. Using first include search order.",
			});
	}
	return map;
}
