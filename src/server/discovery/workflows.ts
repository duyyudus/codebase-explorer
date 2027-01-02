import type { Guide, Location, Workflow } from "../../guide";
import type { SemanticGraph } from "../semantics";

import { capability, operations } from "./capabilities";

const auxiliary = /(^|\/)(tests?|vendor|third.party|node_modules|scripts?)\//;
export function workflows(g: SemanticGraph, guide: Guide) {
	const units = new Map(g.units.map((u) => [u.path, u]));
	const calls = new Map<string, typeof g.edges>();
	for (const e of g.edges) {
		if (!e.target || !["Resolved", "Probable"].includes(e.confidence)) continue;
		const list = calls.get(e.path) ?? [];
		list.push(e);
		calls.set(e.path, list);
	}
	const candidates = guide.entries
		.filter((e) => !auxiliary.test(e.path))
		.map((entry) => {
			const { path, line, label } = entry;
			const unit = units.get(path);
			const fn = unit?.symbols.find(
				(s) =>
					s.line === line && (s.kind === "function" || s.kind === "method"),
			);
			const match = guide.boundaries?.find(
				(b) => b.handlers.length === 1 && b.handlers[0] === entry,
			);
			const http = /^[A-Z]+ \//.test(label);
			const title =
				http && fn
					? fn.name.replaceAll("_", " ").trim()
					: label === "Entry point"
						? (path.split("/").pop() ?? path)
						: label;
			const score =
				label.endsWith("· executable") &&
				unit?.entries.includes(line) &&
				/\/(simple|minimal|basic)\./.test(path)
					? 105
					: label.startsWith("CLI")
						? 100
						: match?.sse
							? 95
							: match && label.startsWith("POST")
								? 85
								: match
									? 80
									: http
										? 70
										: unit?.entries.includes(line)
											? 60
											: 10;
			return {
				entry,
				title: title.charAt(0).toUpperCase() + title.slice(1),
				score,
				match,
			};
		})
		.sort((a, b) => b.score - a.score);
	const result: Workflow[] = [];
	const expand = (entry: Location, steps: Workflow["steps"]) => {
		const seen = new Set<string>();
		function visit(at: Location, depth: number) {
			const u = units.get(at.path);
			if (!u || depth > 5 || steps.length >= 16) return;
			const index = u.symbols.findIndex((s) => s.line === at.line);
			if (index < 0) return;
			const owner = u.symbols[index];
			const edges = (calls.get(at.path) ?? []).filter((e) => {
				const call = u.calls[e.call];
				return (
					call.caller === index ||
					(call.caller != null &&
						call.line > owner.line &&
						call.line <= owner.endLine)
				);
			});
			const relevance = (e: (typeof edges)[number]) => {
				const call = u.calls[e.call];
				const fn =
					e.target && units.get(e.target.path)?.symbols[e.target.index];
				const action =
					/(^|_)(start|run|process|decode|sample|stream|extract|send|add|load|create|save|generate|dispatch|handle|write|read)(_|$)/i.test(
						call.name,
					);
				return (
					(/(^|_)(process|decode|stream|run|start)(_|$)/i.test(call.name)
						? 50
						: 0) +
					(action ? 100 : 0) +
					(call.caller !== index ? 30 : 0) +
					(e.target?.path !== at.path ? 10 : 0) +
					Math.min(30, fn ? fn.endLine - fn.line : 0)
				);
			};
			const ranked = edges.sort((a, b) => relevance(b) - relevance(a));
			const shortlist = ranked.slice(0, depth === 0 ? 8 : 2);
			const follow = ranked[0];
			for (const e of shortlist.sort(
				(a, b) => u.calls[a.call].line - u.calls[b.call].line,
			)) {
				if (!e.target || steps.length >= 16) continue;
				const symbol = units.get(e.target.path)?.symbols[e.target.index];
				if (!symbol) continue;
				const id =
					at.path +
					":" +
					u.calls[e.call].line +
					":" +
					e.target.path +
					":" +
					symbol.line;
				if (seen.has(id)) continue;
				seen.add(id);
				const call = u.calls[e.call];
				const next = {
					path: e.target.path,
					line: symbol.line,
					label: e.confidence + " · " + symbol.name,
					via: {
						path: at.path,
						line: call.line,
						label:
							call.caller !== index
								? "Nested · " + u.symbols[call.caller ?? index].name
								: owner.name,
					},
				};
				steps.push(next);
				if (e !== follow) continue;
				visit(next, depth + 1);
			}
		}
		visit(entry, 0);
	};
	for (const { entry, title, match } of candidates) {
		const steps: Workflow["steps"] = [];
		if (match)
			steps.push({
				...match.client,
				label:
					"Inferred HTTP client · " +
					match.client.label +
					(match.sse ? " · SSE client" : ""),
			});
		steps.push(entry);
		expand(entry, steps);
		result.push({
			title,
			entry,
			reason: match ? "Matched client and route · " + entry.label : entry.label,
			steps,
		});
	}
	for (const op of operations(result)) {
		expand(op.entry, op.steps);
		result.push(op);
	}
	for (const w of result) w.capability = capability(w);
	return result;
}
