import type { Workflow } from "../../guide";
import type { SemanticGraph } from "../semantics";

// Public declarations help distinguish a reusable interface from helpers that
// happen to be reachable through several programs. Names alone are not proof
// of linkage, so these hints never affect the underlying call graph.
export function annotateInterfaces(graph: SemanticGraph, list: Workflow[]) {
	const units = new Map(graph.units.map((u) => [u.path, u]));
	const packages = new Set(
		graph.build.targets
			.filter((t) => t.path === "package.json" && t.entry)
			.map((t) => t.entry),
	);
	const declarations = new Set<string>(),
		exports = new Set<string>();
	for (const api of graph.api) {
		const symbol = units.get(api.path)?.symbols[api.index];
		if (!symbol) continue;
		if (
			api.evidence.includes("Header declaration") &&
			symbol.kind === "prototype"
		)
			declarations.add(symbol.name);
		if (api.evidence.includes("Explicit export"))
			exports.add(api.path + ":" + symbol.line);
	}
	const exposed = new Set(exports);
	for (const unit of graph.units)
		for (const s of unit.symbols) {
			if (
				s.kind === "function" &&
				!s.internal &&
				!s.owner &&
				declarations.has(s.name)
			)
				exposed.add(unit.path + ":" + s.line);
		}
	// Route handlers often call framework or database methods with no resolved
	// target. Count distinct call expressions separately from linked edges.
	const handlers = new Map<string, Set<string>>();
	for (const path of new Set(
		list
			.filter((w) => /^[A-Z]+ \//.test(w.entry.label))
			.map((w) => w.entry.path),
	)) {
		const unit = units.get(path);
		if (!unit) continue;
		for (const call of unit.calls) {
			if (call.caller === null) continue;
			const owner = unit.symbols[call.caller];
			if (!owner) continue;
			const key = path + ":" + owner.line;
			const calls = handlers.get(key) ?? new Set<string>();
			calls.add([call.receiver, call.name].join("."));
			handlers.set(key, calls);
		}
	}
	for (const w of list) {
		const path = w.entry.path;
		if (/^[A-Z]+ \//.test(w.entry.label))
			w.handlerCalls = handlers.get(path + ":" + w.entry.line)?.size ?? 0;
		if (packages.has(path)) w.packageTarget = true;
		if (w.internal && exposed.has(path + ":" + w.entry.line))
			w.publicApi = true;
		const direct = new Set<string>();
		for (const s of w.steps) {
			if (s.via?.path !== path || s.path === path) continue;
			const id = s.path + ":" + s.line;
			if (exposed.has(id)) direct.add(id);
		}
		if (direct.size) w.publicCalls = direct.size;
	}
}
