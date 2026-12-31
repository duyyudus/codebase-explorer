import type { Snapshot } from "../../index-model";
import type { Context } from "../../intelligence";
import { sourceAt } from "../indexing/source";
import type { SemanticGraph } from "../semantics";
import { ModelError } from "./client";

type Step = { path: string; line: number; name: string; definition: number };
export function traces(graph: SemanticGraph, allowed: Set<string>) {
	const units = new Map(graph.units.map((u) => [u.path, u]));
	const calls = new Map<
		string,
		{ line: number; target: string; cross: boolean }[]
	>();
	const nodes = new Map<string, Step>();
	const incoming = new Map<string, number>();
	const starts = new Map<string, string[]>();
	for (const e of graph.edges) {
		if (
			e.confidence !== "Resolved" ||
			!e.target ||
			!allowed.has(e.path) ||
			!allowed.has(e.target.path)
		)
			continue;
		const unit = units.get(e.path);
		const c = unit?.calls[e.call];
		if (!c || c.caller === null) continue;
		const src = unit?.symbols[c.caller],
			dst = units.get(e.target.path)?.symbols[e.target.index];
		if (!src || !dst || dst.kind === "prototype") continue;
		const key = `${e.path}:${c.caller}`,
			to = `${e.target.path}:${e.target.index}`;
		if (key === to) continue;
		nodes.set(key, {
			path: e.path,
			line: src.line,
			name: src.name,
			definition: src.line,
		});
		nodes.set(to, {
			path: e.target.path,
			line: dst.line,
			name: dst.name,
			definition: dst.line,
		});
		if (!calls.has(key)) {
			const arr = starts.get(e.path) ?? [];
			arr.push(key);
			starts.set(e.path, arr);
		}
		const edges = calls.get(key) ?? [];
		edges.push({ line: c.line, target: to, cross: e.path !== e.target.path });
		calls.set(key, edges);
		incoming.set(to, (incoming.get(to) ?? 0) + 1);
	}
	const rank = (k: string) =>
		(nodes.get(k)?.name === "main" ? 100 : 0) +
		Math.log2(1 + (incoming.get(k) ?? 0)) +
		Math.log2(1 + (calls.get(k)?.length ?? 0)) +
		(calls.get(k)?.some((c) => c.cross) ? 5 : 0);
	return (path: string) => {
		let key = starts
			.get(path)
			?.slice()
			.sort((a, b) => rank(b) - rank(a))[0];
		const visited = new Set<string>(),
			steps: Step[] = [];
		while (key) {
			visited.add(key);
			const node = nodes.get(key);
			if (!node) break;
			const score = (e: { cross: boolean; target: string }) =>
				(e.cross ? 8 : 0) + (calls.has(e.target) ? 5 : 0) + rank(e.target);
			const next: { line: number; target: string } | undefined =
				steps.length < 4
					? calls
							.get(key)
							?.filter((e) => !visited.has(e.target))
							.sort((a, b) => score(b) - score(a))[0]
					: undefined;
			steps.push({ ...node, line: next?.line ?? node.line });
			key = next?.target;
		}
		return steps;
	};
}
export async function traceContext(
	root: string,
	repo: Snapshot,
	steps: Step[],
): Promise<Context> {
	const data: Context = {
		subject: `Static call path · ${steps.map((s) => s.name).join(" → ")}`,
		sampled: true,
		evidence: [],
	};
	for (const [i, s] of steps.entries()) {
		const { source } = await sourceAt(
			root,
			repo,
			s.path,
			repo.analysis[s.path].sourceHash,
		);
		const lines = source?.split(/\r?\n/);
		const next = steps[i + 1];
		const raw = lines?.[s.line - 1]?.trim();
		if (!raw)
			throw new ModelError("Call site changed. Refresh the repository.");
		data.evidence.push({
			path: s.path,
			line: s.line,
			kind: next ? "resolved call" : "definition",
			text: next
				? `${s.name} → ${next.name} (${next.path}:${next.definition}) · ${raw.slice(0, 320)}`
				: raw.slice(0, 320),
		});
	}
	return data;
}
