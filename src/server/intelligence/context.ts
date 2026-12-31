import type { Snapshot } from "../../index-model";
import type { Context, Evidence, Selection } from "../../intelligence";
import { sourceAt } from "../indexing/source";
import { ModelError } from "./client";

export function filesFor(repo: Snapshot, selection: Selection) {
	const { path, symbol } = selection;
	if (typeof path !== "string") throw new ModelError("Invalid selection.");
	if (Object.hasOwn(repo.analysis, path)) {
		const file = repo.analysis[path];
		if (
			symbol !== undefined &&
			(!Number.isInteger(symbol) || !file.definitions[symbol])
		)
			throw new ModelError("Definition no longer available.");
		return [path];
	}
	const files = Object.keys(repo.analysis).filter(
		(p) => (!path || p.startsWith(`${path}/`)) && repo.analysis[p].sourceHash,
	);
	if (symbol !== undefined || !files.length)
		throw new ModelError("No indexed code in this selection.");
	const rank = new Map<string, number>();
	for (const { from, to } of repo.sites) {
		rank.set(from, (rank.get(from) ?? 0) + 2);
		rank.set(to, (rank.get(to) ?? 0) + 1);
	}
	const implementation = (p: string) =>
		repo.analysis[p].definitions.some(
			(d) => d.kind === "function" && d.endLine > d.line,
		);
	const core = files.filter(
		(p) => /^(src|lib|core)\//.test(p) && implementation(p),
	);
	const entries = files.filter(
		(p) =>
			repo.analysis[p].definitions.some((d) => d.name === "main") &&
			!/(^|\/)(vendor|tests?)\//.test(p),
	);
	const top = (paths: string[]) =>
		paths.sort(
			(a, b) => (rank.get(b) ?? 0) - (rank.get(a) ?? 0) || a.localeCompare(b),
		)[0];
	const start =
		top(entries.filter((p) => /(^|\/)(simple|minimal|basic)\./.test(p))) ??
		top(entries);
	const priority = [
		start,
		top(core.filter((p) => !/[.]h(pp|h)?$/.test(p))) ?? top(core),
	];
	return [
		...new Set([
			...priority.filter(Boolean),
			...files.sort(
				(a, b) => (rank.get(b) ?? 0) - (rank.get(a) ?? 0) || a.localeCompare(b),
			),
		]),
	];
}
export async function context(
	root: string,
	repo: Snapshot,
	selection: Selection,
	limit = 9000,
	files = filesFor(repo, selection),
): Promise<Context> {
	const { path, symbol } = selection;
	const def =
		symbol === undefined ? undefined : repo.analysis[path].definitions[symbol];
	const subject = def
		? `${path} · ${def.name} at line ${def.line}`
		: path || repo.name;
	const data: Context = { subject, evidence: [], sampled: files.length > 3 };
	const selected = files.slice(0, 3);
	const perFile = Math.floor(
		(limit - Buffer.byteLength(JSON.stringify(data)) - 32) / selected.length,
	);
	for (const file of selected) {
		const info = repo.analysis[file];
		const { source } = await sourceAt(root, repo, file, info.sourceHash);
		if (source === undefined)
			throw new ModelError(
				"Source changed or unavailable. Refresh the repository.",
			);
		const lines = source.split(/\r?\n/);
		const start = def?.line ?? 1,
			end = Math.min(lines.length, def?.endLine ?? lines.length);
		let left = perFile;
		const used = new Set<number>();
		function add(line: number, kind: Evidence["kind"], note = "") {
			const raw = lines[line - 1]?.trim();
			if (!raw || used.has(line)) return;
			const text = raw.slice(0, 320) + note;
			const item = { path: file, line, text, kind };
			const size = Buffer.byteLength(JSON.stringify(item)) + 1;
			if (size > left) {
				data.sampled = true;
				return;
			}
			if (raw.length > 320) data.sampled = true;
			data.evidence.push(item);
			left -= size;
			used.add(line);
		}
		if (def) add(start, "definition");
		const links = repo.sites.filter((s) => s.from === file);
		for (const s of links.slice(0, def ? 3 : 5))
			add(s.line, s.inferred ? "inferred link" : "import", ` → ${s.to}`);
		if (!def)
			for (const d of info.definitions.slice(0, 10)) add(d.line, "definition");
		// Reserve room for calls throughout long bodies before filling in nearby lines.
		const calls: number[] = [];
		for (let i = start; i <= end; i++)
			if (/\b(?!if\b|while\b|for\b|switch\b)\w+\s*\(/.test(lines[i - 1] ?? ""))
				calls.push(i);
		const capacity = Math.max(1, Math.floor(left / 180));
		for (let i = 0; i < Math.min(capacity, calls.length); i++) {
			const at =
				calls.length <= capacity
					? i
					: Math.round((i * (calls.length - 1)) / Math.max(1, capacity - 1));
			add(calls[at], "source");
		}
		for (let line = start; line <= end && left > 75; line++)
			add(line, "source");
		if (
			used.size < end - start + 1 ||
			info.errors.length ||
			lines
				.slice(start - 1, end)
				.some((line, i) => line.trim() && !used.has(start + i))
		)
			data.sampled = true;
	}
	data.evidence.sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line);
	if (!data.evidence.length || Buffer.byteLength(JSON.stringify(data)) > limit)
		throw new ModelError("No source fits the context budget.");
	return data;
}
