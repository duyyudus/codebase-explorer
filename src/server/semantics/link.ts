import type { Site } from "../../graph/dependencies";
import { family } from "../../symbols";
import type { Call, SymbolInfo, Unit } from "./extract";

export type Ref = { path: string; index: number };
type Match = Ref & { symbol: SymbolInfo };
export type Edge = {
	path: string;
	call: number;
	confidence: "Resolved" | "Probable" | "Ambiguous" | "Unresolved";
	reason: string;
	target?: Ref;
};
function key(path: string, name: string) {
	return `${family(path)}:${name}`;
}

function resolve(
	path: string,
	c: Call,
	caller: SymbolInfo | undefined,
	pool: Match[],
	deps: Set<string>,
	partial: Set<string>,
): Omit<Edge, "path" | "call"> {
	let possible = pool.filter(
		(m) =>
			(m.path === path || !m.symbol.internal) &&
			(c.arity === undefined ||
				m.symbol.arity === undefined ||
				c.arity === m.symbol.arity),
	);
	const native = family(path) === "native";
	let owner = caller?.owner;
	if (c.receiver) {
		if (!/^(self|cls|this)$/.test(c.receiver)) {
			const typed = caller?.signature
				.split(/[(,)]/)
				.find(
					(arg) =>
						arg.trim().endsWith(` ${c.receiver}`) ||
						arg.endsWith(`*${c.receiver}`),
				);
			owner = typed?.match(/(?:^|\s)(\w+)\s*[*&]*\s*\w+$/)?.[1] ?? c.receiver;
		}
		possible = possible.filter((m) => owner && m.symbol.owner === owner);
	} else {
		const scoped = possible.filter((m) => owner && m.symbol.owner === owner);
		possible = scoped.length ? scoped : possible.filter((m) => !m.symbol.owner);
	}
	const local = possible.filter(
		(m) => m.path === path && m.symbol.kind !== "prototype",
	);
	const direct = possible.filter((m) => deps.has(m.path));
	const declared = possible.some(
		(m) =>
			(m.path === path || deps.has(m.path)) && m.symbol.kind === "prototype",
	);
	const directBodies = direct.filter(
		(m) =>
			m.symbol.kind !== "prototype" &&
			(native || family(path) === "python" || m.symbol.exported),
	);
	const choices = local.length
		? local
		: directBodies.length
			? directBodies
			: native && declared
				? possible.filter((m) => m.symbol.kind !== "prototype")
				: [];
	if (!choices.length)
		return {
			confidence: "Unresolved",
			reason: "No supported visible definition",
		};
	if (choices.length > 1)
		return {
			confidence: "Ambiguous",
			reason: "Multiple compatible definitions",
		};
	const m = choices[0];
	const strong =
		local.length &&
		!c.receiver &&
		!partial.has(path) &&
		!partial.has(m.path) &&
		c.arity !== undefined &&
		m.symbol.arity === c.arity;
	return {
		target: { path: m.path, index: m.index },
		confidence: strong ? "Resolved" : "Probable",
		reason: local.length
			? "Same file and scope"
			: directBodies.length
				? "Direct dependency"
				: "Visible prototype and unique implementation",
	};
}
export function link(
	units: Unit[],
	sites: Site[],
	partial = new Set<string>(),
) {
	const pool = new Map<string, Match[]>(),
		imports = new Map<string, Set<string>>();
	for (const { from, to } of sites) {
		if (!imports.has(from)) imports.set(from, new Set());
		imports.get(from)?.add(to);
	}
	for (const { path, symbols } of units)
		symbols.forEach((symbol, index) => {
			if (symbol.kind === "type") return;
			const k = key(path, symbol.name);
			const group = pool.get(k) ?? [];
			group.push({ path, index, symbol });
			pool.set(k, group);
		});
	const edges: Edge[] = [];
	for (const { path, symbols, calls } of units) {
		const deps = imports.get(path) ?? new Set<string>();
		for (const [call, c] of calls.entries())
			edges.push({
				path,
				call,
				...resolve(
					path,
					c,
					c.caller === null ? undefined : symbols[c.caller],
					pool.get(key(path, c.name)) ?? [],
					deps,
					partial,
				),
			});
	}
	return edges;
}
