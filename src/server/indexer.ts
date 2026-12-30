import { createHash } from "node:crypto";
import { lstat, readdir, readFile, realpath, stat } from "node:fs/promises";
import { basename, isAbsolute, join, relative, sep } from "node:path";
import ignore from "ignore";
import type { Analyzer, ScanProgress, Snapshot } from "../index-model";
import { attachClangTypes } from "./clang";
import { compilePaths } from "./compile-db";
import { isNative, nativeAnalyzer, resolveHeaders } from "./native";
import { python, resolveImports } from "./python";
import { isScript, resolveScripts, scripts } from "./scripts";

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
function analyzerFor(path: string, native: Analyzer): Analyzer | undefined {
	return path.endsWith(".py")
		? python
		: isNative(path)
			? native
			: isScript(path)
				? scripts
				: undefined;
}
type Rule = { dir: string; matcher: ReturnType<typeof ignore> };
export async function indexRepository(
	input: string,
	includeDirs: string[] = [],
	options: {
		onProgress?: (progress: ScanProgress) => void;
		maxMiB?: number;
		annotations?: string[];
		database?: string;
		clangAst?: string;
	} = {},
) {
	const root = await realpath(input);
	const native = nativeAnalyzer(new Set(options.annotations));
	const limit = options.maxMiB ?? 8;
	if (!(await stat(root)).isDirectory())
		throw Error("Expected a repository directory");
	const configs = new Map<string, string>();
	const repo: Snapshot = {
		name: basename(root),
		files: [],
		analysis: Object.create(null),
		issues: [],
		sites: [],
	};
	const queue: { path: string; analyzer: Analyzer }[] = [];
	const started = Date.now();
	let last = 0;
	function report(phase: ScanProgress["phase"], processed = 0, path?: string) {
		if (!options.onProgress) return;
		const now = Date.now();
		if (path && (phase !== "analyze" || processed > 0) && now - last < 100)
			return;
		last = now;
		options.onProgress({
			name: repo.name,
			phase,
			found: repo.files.length,
			processed,
			total: queue.length,
			path,
			started,
		});
	}
	report("discover");
	const read = (path: string, max = limit) => readText(root, path, max);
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
		for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
			const path = dir + entry.name;
			if (
				entry.isSymbolicLink() ||
				excluded.has(entry.name) ||
				entry.name.endsWith(".egg-info")
			)
				continue;
			const directory = entry.isDirectory();
			const key = path + (directory ? "/" : "");
			let ignored = false;
			for (const rule of rules) {
				const result = rule.matcher.test(key.slice(rule.dir.length));
				if (result.ignored || result.unignored) ignored = result.ignored;
			}
			if (ignored) continue;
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
	report("analyze");
	for (const [i, { path, analyzer }] of queue.entries()) {
		report("analyze", i, path);
		try {
			const source = await read(path);
			const data = analyzer.analyze(source, path);
			data.sourceHash = digest(source);
			repo.analysis[path] = data;
			for (const message of data.errors) repo.issues.push({ path, message });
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
	report("resolve", queue.length);
	resolveImports(repo);
	resolveScripts(repo, configs);
	let commands = new Map<string, string[]>();
	for (const name of options.database
		? [options.database]
		: ["compile_commands.json", "build/compile_commands.json"]) {
		try {
			commands = compilePaths(root, name, await read(name, 64), repo.issues);
			repo.buildEntries = commands.size;
			break;
		} catch (e) {
			if (
				options.database ||
				!(e instanceof Error && "code" in e && e.code === "ENOENT")
			)
				repo.issues.push({
					path: name,
					message: "Cannot read compilation database",
				});
		}
	}
	resolveHeaders(repo, includeDirs, commands);
	if (options.clangAst) {
		try {
			const attached = attachClangTypes(
				repo,
				root,
				await read(options.clangAst, 128),
			);
			if (!attached)
				repo.issues.push({
					path: options.clangAst,
					message: "No matching Clang declarations",
				});
		} catch {
			repo.issues.push({
				path: options.clangAst,
				message: "Cannot read Clang JSON AST",
			});
		}
	}
	report("prepare", queue.length);
	return repo;
}

async function readText(root: string, path: string, max: number) {
	const full = join(root, path);
	const info = await lstat(full);
	const rel = relative(root, await realpath(full));
	if (
		!info.isFile() ||
		isAbsolute(rel) ||
		rel === ".." ||
		rel.startsWith(`..${sep}`)
	)
		throw Error("Unsafe path");
	if (info.size > max * 1024 * 1024) throw Error(`Larger than ${max} MiB`);
	return new TextDecoder("utf-8", { fatal: true }).decode(await readFile(full));
}

function digest(source: string) {
	return createHash("sha256").update(source).digest("hex");
}
export async function sourceAt(
	root: string,
	snapshot: Snapshot | undefined,
	path: unknown,
	hash: unknown,
	max = 8,
) {
	if (
		!snapshot ||
		typeof path !== "string" ||
		!Object.hasOwn(snapshot.analysis, path)
	)
		return { status: 404 };
	if (typeof hash === "string" && snapshot.analysis[path].sourceHash === hash) {
		try {
			const source = await readText(root, path, max);
			if (digest(source) === hash) return { status: 200, source };
		} catch {
			/* Removed or no longer readable since indexing. */
		}
	}
	return { status: 409 };
}
