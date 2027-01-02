import type { Guide, Location, Workflow } from "../../guide";
import { markRouteTopics } from "./overview-resources";
import { markPurpose } from "./purpose";
// Match complete source paths, command names or symbol identifiers, never substrings.
export function markDocumented(guide: Guide, readme: string) {
	markRouteTopics(guide, readme);
	markPurpose(guide, readme);
	const words = new Set(readme.toLowerCase().match(/[\p{L}\p{N}_.-]+/gu) ?? []);
	const paths = new Set(
		readme
			.toLowerCase()
			.match(/[\p{L}\p{N}_./-]+/gu)
			?.map((p) => p.replace(/^\.\//, "")) ?? [],
	);
	const linkedDirs = new Set<string>();
	for (const link of readme.matchAll(
		/\]\((?:\.\/)?([\w./-]+)(?:#.*?|\?.*?)?\)/g,
	)) {
		const dir = link[1].replace(/(?:\/readme(?:\.md)?|\/)$/i, "");
		if (dir !== link[1]) linkedDirs.add(dir.toLowerCase());
	}
	for (const w of guide.workflows ?? []) {
		const { path, label } = w.entry;
		if (linkedDirs.has(path.toLowerCase().split("/").slice(0, -1).join("/")))
			w.documentationLink = true;
		const name = label.startsWith("CLI · ")
			? label.split(" · ")[1].split(" → ")[0]
			: label.endsWith("· executable")
				? label.split(" · ")[0]
				: w.internal
					? label.split(" · ").at(-1)
					: undefined;
		// Naming a file documents that file, not each library symbol inside it.
		if (
			(paths.has(path.toLowerCase()) && !label.startsWith("Public API · ")) ||
			(name && words.has(name.toLowerCase()))
		)
			w.documented = true;
	}
}
export function entryKind(w: Workflow) {
	const label = w.entry.label;
	if (w.internal) return "internal";
	if (label.startsWith("CLI")) return "command";
	if (label.endsWith("· executable")) return "executable";
	if (w.entry.path.split("/").at(-1) === "__main__.py") return "package launch";
	if (w.steps[0]?.label.includes("SSE client")) return "streaming client";
	if (w.reason.startsWith("Matched")) return "matched request";
	return /^[A-Z]+ \//.test(label) ? "route" : "entry";
}
// Entries declared by a manifest or launcher, or reached by a known client.
export const isDeclared = (kind: string) =>
	kind !== "internal" && kind !== "route" && kind !== "entry";
const id = (s: Location) => s.path + ":" + s.line;
// The graph sample, not the vocabulary of the project, determines reuse.
export function signals(guide: Guide) {
	const list = guide.workflows ?? [];
	const callers = new Map<string, Set<string>>();
	for (const w of list) {
		if (w.internal) continue;
		for (const s of w.steps) {
			if (!s.via) continue;
			const key = id(s);
			const set = callers.get(key) ?? new Set<string>();
			set.add(id(w.entry));
			callers.set(key, set);
		}
	}
	return list.map((w) => {
		const linked = w.steps.filter(
			(s) => s.via && s !== w.entry && id(s) !== id(w.entry),
		);
		const sites = new Set(linked.map(id));
		const files = new Set([w.entry.path, ...linked.map((s) => s.path)]);
		const kind = entryKind(w);
		const reach = callers.get(id(w.entry))?.size ?? 0;
		const shared = [...sites].filter(
			(k) => (callers.get(k)?.size ?? 0) > 1,
		).length;
		return { kind, reach, shared, sites, files: files.size };
	});
}
