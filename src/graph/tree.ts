export type Row = { path: string; depth: number; count: number };
export function ancestors(path: string) {
	const parts = path.split("/");
	return parts.slice(1).map((_, i) => parts.slice(0, i + 1).join("/"));
}
export function visible(path: string, open: Set<string>) {
	return ancestors(path).find((p) => !open.has(p)) ?? path;
}
export function tree(files: string[]) {
	const counts = new Map<string, number>();
	for (const file of files) {
		for (const p of ancestors(file)) counts.set(p, (counts.get(p) ?? 0) + 1);
		counts.set(file, 0);
	}
	return Array.from(counts, ([path, count]) => ({
		path,
		count,
		depth: ancestors(path).length,
	}));
}
