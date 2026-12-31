import type { Match } from "./edges";
import type { Call, SymbolInfo } from "./extract";
import type { receivers } from "./receivers";

export function callable(
	path: string,
	c: Call,
	caller: SymbolInfo | undefined,
	symbols: SymbolInfo[],
	types: ReturnType<typeof receivers>,
	operators: Match[],
) {
	if (c.receiver || c.arity === undefined) return;
	const argc = c.arity;
	function accepts(s: SymbolInfo) {
		const p = s.parameters;
		return p && argc >= p.min && argc <= p.max;
	}
	if (c.closure !== undefined) {
		const lambda = symbols[c.closure];
		if (lambda?.lambda && accepts(lambda))
			return {
				target: { path, index: c.closure },
				confidence: "Probable" as const,
				reason: "Local lambda in lexical scope",
			};
		return;
	}
	if (!caller?.owner || c.shadowed || c.bound) return;
	const owner = types.infer({ ...c, receiver: c.name }, caller);
	if (!owner) return;
	const all = operators.filter(
		(m) => m.symbol.owner === owner && types.visible.has(m.path),
	);
	if (
		!all.length ||
		all.some(
			(m) =>
				!m.symbol.parameters ||
				m.symbol.kind === "prototype" ||
				/\bvirtual\b/.test(m.symbol.signature),
		)
	)
		return;
	const compatible = all.filter((m) => accepts(m.symbol));
	const hits = compatible.filter(
		(m) =>
			!(
				c.literal !== undefined &&
				m.symbol.parameters?.kind[c.literal] === "integer"
			),
	);
	if (hits.length !== 1) return;
	const hit = hits[0];
	if (
		compatible.length > 1 &&
		c.literal !== undefined &&
		hit.symbol.parameters?.kind[c.literal] !== "cstring"
	)
		return;
	return {
		target: { path: hit.path, index: hit.index },
		confidence: "Probable" as const,
		reason: `Callable field ${owner}::operator()`,
	};
}
