import { type FSWatcher, watch } from "node:fs";
import { sep } from "node:path";
import type { IndexOptions } from "./indexing/context";
import { excludedName } from "./indexing/discovery";

// Keep one watcher per workspace. Browsers renew it with a cheap revision check.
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
	let idle: NodeJS.Timeout | undefined;
	let debounce: NodeJS.Timeout | undefined;
	let first = 0;
	function close() {
		clearTimeout(idle);
		clearTimeout(debounce);
		first = 0;
		watcher?.close();
		watcher = undefined;
	}
	function changed(filename: string | null) {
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
		clearTimeout(debounce);
		// Coalesce editor save bursts, but do not starve continuous writes.
		first ||= Date.now();
		debounce = setTimeout(
			() => {
				first = 0;
				revision++;
			},
			Math.min(300, Math.max(0, 2000 - Date.now() + first)),
		);
		debounce.unref();
	}
	function current() {
		if (!watcher) {
			try {
				watcher = watch(
					root,
					{ recursive: true, persistent: false },
					(_, file) => changed(file),
				);
				watcher.on("error", close);
				// Changes may have happened while no browser was listening.
				revision++;
			} catch {
				return null;
			}
		}
		clearTimeout(idle);
		idle = setTimeout(close, 60000);
		idle.unref();
		return revision;
	}
	return {
		current,
		close,
		onIgnoreRules: (rules: typeof ignored) => {
			ignored = rules;
		},
	};
}
