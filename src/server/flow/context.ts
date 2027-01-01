import type { Flow } from "../../flow";
import type { Snapshot } from "../../index-model";
import type { Context, Evidence } from "../../intelligence";
import { sourceAt } from "../indexing/source";
import { ModelError } from "../intelligence/client";

// Rebuild evidence from verified source, never from client-supplied text.
export async function stepContext(
	root: string,
	repo: Snapshot,
	flow: Flow,
	index: number,
): Promise<Context> {
	const s = flow.steps[index];
	if (!Number.isInteger(index) || !s)
		throw new ModelError("Choose an indexed flow step.");
	const path = flow.origin.path;
	const ctx: Context = {
		subject: `${flow.owner} · ${s.kind} · ${s.name} · ${path}:${s.line}`,
		sampled: true,
		evidence: [],
		flow: {
			input: s.input,
			output: s.output,
			confidence:
				s.link?.confidence ?? (s.kind === "Call" ? "Unresolved" : "Syntax"),
			reason: s.link?.reason,
			callback: s.guards.some((g) => g.text.startsWith("Callback ·")),
		},
	};
	async function read(file: string) {
		const { source } = await sourceAt(
			root,
			repo,
			file,
			repo.analysis[file]?.sourceHash,
		);
		if (source === undefined)
			throw new ModelError("Source changed. Refresh the project.");
		return source.split(/\r?\n/);
	}
	const lines = await read(path);
	function add(
		line: number,
		kind: Evidence["kind"] = "source",
		file = path,
		content = lines,
	) {
		const text = content[line - 1]?.trim().slice(0, 300);
		if (!text || ctx.evidence.some((e) => e.path === file && e.line === line))
			return;
		ctx.evidence.push({ path: file, line, kind, text });
		if (Buffer.byteLength(JSON.stringify(ctx)) > 9400) ctx.evidence.pop();
	}
	add(s.line);
	add(flow.line, "definition");
	for (const g of s.guards.slice(-6)) add(g.line);
	const target = s.link?.target;
	if (target) {
		const other = target.path === path ? lines : await read(target.path);
		add(target.line, "definition", target.path, other);
		const definition =
			target.symbol === undefined
				? undefined
				: repo.analysis[target.path].definitions[target.symbol];
		if (definition)
			for (
				let i = target.line + 1;
				i <= Math.min(target.line + 6, definition.endLine);
				i++
			)
				add(i, "source", target.path, other);
	}
	const def = repo.analysis[path].definitions[flow.origin.symbol];
	for (
		let i = Math.max(def.line, s.line - 2);
		i <= Math.min(def.endLine, s.line + 5);
		i++
	)
		add(i);
	for (const item of flow.steps.slice(index + 1, index + 25)) {
		if (item.line > s.line + 32) break;
		if (item.kind === "Exit" || item.link?.target) add(item.line);
	}
	if (!ctx.evidence.length)
		throw new ModelError("No usable source for this step.");
	return ctx;
}
