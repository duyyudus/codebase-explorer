import { readdir } from "node:fs/promises";
import { join } from "node:path";
import ignore from "ignore";
import { nativeAnalyzer } from "../analyzers/native";
import { analyzerFor } from "../analyzers/registry";
import type { Context } from "./context";

const excluded = new Set([
	".git",
	".hg",
	".svn",
	"node_modules",
	"__pycache__",
	".venv",
	"venv",
	".tox",
	".nox",
	".mypy_cache",
	".pytest_cache",
	".ruff_cache",
	"dist",
	"build",
	"site-packages",
]);
export function excludedName(name: string) {
	return excluded.has(name) || name.endsWith(".egg-info");
}
type Rule = { dir: string; matcher: ReturnType<typeof ignore> };
function isIgnored(key: string, rules: Rule[]) {
	let ignored = false;
	for (const rule of rules) {
		const result = rule.matcher.test(key.slice(rule.dir.length));
		if (result.ignored || result.unignored) ignored = result.ignored;
	}
	return ignored;
}
export async function discover({
	root,
	repo,
	queue,
	configs,
	options,
	read,
	report,
}: Context) {
	const policies = new Map<string, Rule[]>();
	const annotations = new Set(options.annotations);
	const native = nativeAnalyzer(annotations, options.onPass);
	async function walk(dir: string, rules: Rule[]) {
		const entries = await readdir(join(root, dir), { withFileTypes: true });
		if (entries.some((e) => e.name === ".gitignore" && e.isFile())) {
			const path = `${dir}.gitignore`;
			try {
				rules = [
					...rules,
					{
						dir,
						matcher: ignore({ ignorecase: process.platform === "win32" }).add(
							await read(path),
						),
					},
				];
			} catch {
				repo.issues.push({
					path,
					message: "Cannot read ignore rules. Skipped directory.",
				});
				return;
			}
		}
		if (options.onIgnoreRules) policies.set(dir, rules);
		for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
			const path = dir + entry.name;
			if (entry.isSymbolicLink() || excludedName(entry.name)) continue;
			const directory = entry.isDirectory();
			const key = path + (directory ? "/" : "");
			if (isIgnored(key, rules)) continue;
			try {
				if (directory) {
					await walk(key, rules);
					continue;
				}
				if (!entry.isFile()) continue;
				repo.files.push(path);
				report("discover", 0, path);
				if (/^(?:package|(?:js|ts)config(?:\.[^/]*)?)\.json$/.test(entry.name))
					configs.set(path, await read(path));
				const analyzer = analyzerFor(path, native);
				if (analyzer) queue.push({ path, analyzer });
			} catch (err) {
				repo.issues.push({
					path,
					message:
						err instanceof Error && !("code" in err)
							? err.message
							: "Unable to read entry",
				});
			}
		}
	}
	await walk("", []);
	options.onIgnoreRules?.((path) => {
		// For new directories, use the nearest existing ancestor's ignore rules.
		let dir = path.slice(0, path.lastIndexOf("/") + 1);
		while (dir && !policies.has(dir))
			dir = dir.slice(0, dir.lastIndexOf("/", dir.length - 2) + 1);
		return isIgnored(path, policies.get(dir) ?? []);
	});
}
