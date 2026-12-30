import { create } from "zustand";
import { status } from "../coverage";
import { packageColors } from "../features/map/package-colors";
import { searchIndex } from "../features/search/search-index";
import { ancestors, tree } from "../graph/tree";
import type { Snapshot } from "../index-model";
export function derive(repo: Snapshot) {
	const { files, sites, demo: sample } = repo;
	const rows = tree(files);
	const rootCounts = new Map<string, number>();
	for (const site of sites) {
		const root = site.from.split("/")[0];
		rootCounts.set(root, (rootCounts.get(root) ?? 0) + 1);
	}
	const maxImports = Array.from(rootCounts.values()).reduce(
		(a, b) => Math.max(a, b),
		1,
	);
	const roots = rows.filter((r) => !r.depth);
	const colors = packageColors(roots);
	const presets = [sample ? "Packages" : "Top level", "Folders", "All files"];
	const expanded = (level: number) =>
		new Set(
			rows
				.filter((r) => r.count && (level === 2 || r.depth < level))
				.map((r) => r.path),
		);
	const initialOpen = sample
		? new Set([...expanded(1), "checkout/services", "inventory/storage"])
		: expanded(0);
	const find = searchIndex(rows, repo);
	const matches = new Map<string, Set<string>>();
	for (const file of files) {
		const key = status(repo, file);
		const paths = matches.get(key) ?? new Set();
		for (const path of [...ancestors(file), file]) paths.add(path);
		matches.set(key, paths);
	}
	return {
		files,
		sites,
		sample,
		rows,
		rootCounts,
		maxImports,
		roots,
		colors,
		presets,
		expanded,
		find,
		matches,
		repo,
		initialOpen,
	};
}
export const repository = create<{ current: ReturnType<typeof derive> | null }>(
	() => ({ current: null }),
);
export function useRepository() {
	const current = repository((s) => s.current);
	if (!current) throw Error("Repository unavailable");
	return current;
}
