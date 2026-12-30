import { type FSWatcher, watch } from "node:fs";
import { sep } from "node:path";
import type { IndexOptions } from "./indexing/context";
import { excludedName } from "./indexing/discovery";

// Keep one watcher per workspace. Active streams keep it alive.
export function watchProject(root: string, options: IndexOptions) {
	const inputs = new Set(
		[
			options.database ?? "build/compile_commands.json",
			"compile_commands.json",
			options.clangAst,
		]
			.filter((p): p is string => !!p)
			.map((p) => p.replaceAll("\\", "/")),
	);
	let ignored: (path: string) => boolean = () => false;
	let watcher: FSWatcher | undefined;
	let revision = 0;
	type Listener = (revision: number | null) => void;
	const listeners = new Set<Listener>();
	function idleWhenUnused() {
		clearTimeout(idle);
		if (!listeners.size) {
			idle = setTimeout(close, 60000);
			idle.unref();
		}
	}
	function subscribe(listener: Listener) {
		const value = current();
		if (value !== null) {
			listeners.add(listener);
			clearTimeout(idle);
		}
		// Send the current version even after a reconnect to catch missed events.
		listener(value);
		return () => {
			if (listeners.delete(listener)) idleWhenUnused();
		};
	}
	// Undefined means discovery is required. Swap sets at scan start so that
	// notifications arriving during a scan belong to the next revision.
	let paths: Set<string> | undefined;
	function take() {
		const batch = paths;
		paths = new Set();
		return batch;
	}
	function invalidate() {
		paths = undefined;
	}

	let idle: NodeJS.Timeout | undefined;
	let debounce: NodeJS.Timeout | undefined;
	let first = 0;
	function close() {
		invalidate();
		clearTimeout(idle);
		clearTimeout(debounce);
		first = 0;
		watcher?.close();
		watcher = undefined;
		const active = [...listeners];
		listeners.clear();
		for (const notify of active) notify(null);
	}
	function changed(event: string, filename: string | null) {
		const path = filename?.split(sep).join("/");
		if (path && !inputs.has(path)) {
			const parts = path.split("/");
			if (parts.some(excludedName)) return;
			if (
				parts.at(-1) !== ".gitignore" &&
				!parts.some((p) => !p || p === "." || p === "..") &&
				ignored(path)
			)
				return;
		}
		if (
			!path ||
			event !== "change" ||
			inputs.has(path) ||
			path
				.split("/")
				.some(
					(part) =>
						!part || part === "." || part === ".." || part === ".gitignore",
				)
		)
			invalidate();
		else if (paths) {
			paths.add(path);
			if (paths.size > 64) invalidate();
		}
		clearTimeout(debounce);
		// Coalesce editor save bursts, but do not starve continuous writes.
		first ||= Date.now();
		debounce = setTimeout(
			() => {
				first = 0;
				revision++;
				for (const notify of listeners) notify(revision);
			},
			Math.min(300, Math.max(0, 2000 - Date.now() + first)),
		);
		debounce.unref();
	}
	function current() {
		if (!watcher) {
			invalidate();
			try {
				watcher = watch(root, { recursive: true, persistent: false }, changed);
				watcher.on("error", close);
				// Changes may have happened while no browser was listening.
				revision++;
			} catch {
				return null;
			}
		}
		idleWhenUnused();
		return revision;
	}
	return {
		current,
		subscribe,
		take,
		invalidate,
		close,
		onIgnoreRules: (rules: typeof ignored) => {
			ignored = rules;
		},
	};
}
