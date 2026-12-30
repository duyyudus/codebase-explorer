import { createHash } from "node:crypto";
import { lstat, readdir, readFile, realpath, stat } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { basename, isAbsolute, join, relative, sep } from "node:path";
import ignore from "ignore";
import type {
	Analysis,
	Analyzer,
	ScanProgress,
	Snapshot,
} from "../index-model";
import { attachClangTypes } from "./clang";
import { compilePaths } from "./compile-db";
import { HeaderRecovery, largeSourceBytes } from "./header-recovery";
import {
	isNative,
	nativeAnalyzer,
	type PassTiming,
	resolveHeaders,
} from "./native";
import { parserProcess } from "./parallel";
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
export function analyzerFor(
	path: string,
	native: Analyzer,
): Analyzer | undefined {
	return path.endsWith(".py")
		? python
		: isNative(path)
			? native
			: isScript(path)
				? scripts
				: undefined;
}
// Keep cache compatibility metadata private to the local process.
const parserKeys = new WeakMap<Snapshot, string>();
export function defaultWorkers(
	files: number,
	threads = availableParallelism(),
) {
	return files < 200 ? 1 : Math.max(1, Math.min(16, threads - 4));
}

// Prioritize outliers without starting every memory-heavy parse together.
// This is a scheduling hint only. readText still validates each file at open.
async function dispatchOrder(
	root: string,
	queue: { path: string }[],
	workers: number,
) {
	const order = queue.map((_, i) => i);
	if (workers <= 1) return order;
	const large = new Uint8Array(queue.length);
	let cursor = 0;
	async function measure() {
		while (cursor < queue.length) {
			const i = cursor++;
			try {
				const info = await lstat(join(root, queue[i].path));
				if (info.size >= largeSourceBytes) large[i] = 1;
			} catch {
				/* The reader reports inaccessible paths. */
			}
		}
	}
	await Promise.all(Array.from({ length: workers }, measure));
	return order.sort((a, b) => large[b] - large[a]);
}
type Rule = { dir: string; matcher: ReturnType<typeof ignore> };
export async function indexRepository(
	input: string,
	includeDirs: string[] = [],
	options: {
		onProgress?: (progress: ScanProgress) => void;
		maxMiB?: number;
		workers?: number;
		parallelRecovery?: boolean;
		onPass?: (event: PassTiming) => void;
		onTask?: (event: {
			lane: number;
			path: string;
			start: number;
			ready: number;
			finish: number;
			size: number;
		}) => void;
		previous?: Snapshot;
		annotations?: string[];
		database?: string;
		clangAst?: string;
	} = {},
) {
	const root = await realpath(input);
	const parserKey = JSON.stringify([root, options.annotations ?? []]);
	const reuse =
		options.previous &&
		!options.clangAst &&
		parserKeys.get(options.previous) === parserKey
			? options.previous.analysis
			: undefined;
	const annotations = new Set(options.annotations);
	const native = nativeAnalyzer(annotations, options.onPass);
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
		if (
			path &&
			(phase !== "analyze" ||
				(processed > 0 && processed < queue.length - 1)) &&
			now - last < 100
		)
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

	const workers = options.workers ?? defaultWorkers(queue.length);
	if (!Number.isInteger(workers) || workers < 1 || workers > 16)
		throw Error("Expected 1 to 16 workers");
	const order = await dispatchOrder(root, queue, reuse ? 1 : workers);
	const results = new Array<Analysis | string>(queue.length);
	const recovery =
		workers > 1 && options.parallelRecovery !== false
			? new HeaderRecovery(annotations, options.onPass)
			: undefined;
	const active = new Set<string>();
	let next = 0,
		done = 0;
	async function run(_: unknown, lane: number) {
		let parser: ReturnType<typeof parserProcess> | undefined;
		let parallel = workers > 1;
		try {
			while (next < queue.length) {
				const helper =
					parser && !parser.stopped && parallel
						? recovery?.claim(parser)
						: undefined;
				if (helper) {
					await helper;
					continue;
				}
				const i = order[next++];
				const { path, analyzer } = queue[i];
				active.add(path);
				if (done || next === 1) report("analyze", done, path);
				try {
					const start = options.onTask ? performance.now() : 0;
					const source = await read(path);
					const hash = digest(source);
					const ready = options.onTask ? performance.now() : 0;
					const previous = reuse?.[path];
					if (previous?.sourceHash === hash) {
						results[i] = previous;
					} else {
						let data: Analysis;
						if (parallel) {
							try {
								parser ??= parserProcess(options.annotations ?? []);
								data = await (recovery?.analyze(parser, source, path) ??
									parser.analyze(source, path));
							} catch (err) {
								if (parser && !parser.stopped) throw err;
								parallel = false;
								data = analyzer.analyze(source, path);
							}
						} else data = analyzer.analyze(source, path);
						data.sourceHash = hash;
						results[i] = data;
					}
					options.onTask?.({
						lane,
						path,
						start,
						ready,
						finish: performance.now(),
						size: source.length,
					});
				} catch (err) {
					results[i] =
						err instanceof Error && !("code" in err)
							? err.message
							: "Unable to read entry";
				}
				done++;
				active.delete(path);
				// The last file can still need several seconds of parser recovery.
				if (next === queue.length && active.size === 1)
					report("analyze", done, [...active][0]);
			}
		} finally {
			parser?.close();
		}
	}
	await Promise.all(
		Array.from({ length: Math.min(queue.length, workers) }, run),
	);
	// Preserve discovery order for resolution, diagnostics and stable snapshots.
	for (const [i, data] of results.entries()) {
		const path = queue[i].path;
		if (typeof data === "string") {
			repo.issues.push({ path, message: data });
			continue;
		}
		repo.analysis[path] = data;
		for (const message of data.errors) repo.issues.push({ path, message });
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
	if (!options.clangAst) parserKeys.set(repo, parserKey);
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
