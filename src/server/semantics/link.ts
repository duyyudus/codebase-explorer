import type { Site } from "../../graph/dependencies";
import type { Snapshot } from "../../index-model";
import { family } from "../../symbols";
import { callable } from "./callable";
import { classify } from "./coverage";
import type { Edge, Match, Resolution } from "./edges";
import { evidence } from "./evidence";
import type { Call, SymbolInfo, Unit } from "./extract";
import { nativeScopes } from "./native-links";
import { receivers } from "./receivers";

export type { Edge, Ref } from "./edges";

function key(path: string, name: string) {
	return `${family(path)}:${name}`;
}

function parameterType(s: SymbolInfo | undefined, name: string) {
	const typed = s?.signature.split(/[(,)]/).find(
		(arg) =>
			arg
				.trim()
				.split(/[\s*&]+/)
				.at(-1) === name,
	);
	return typed
		?.match(/(?:^|\s)(\w+)\s*[*&]*\s+\w+$|(?:^|\s)(\w+)\s*[*&]+\w+$/)
		?.slice(1)
		.find(Boolean);
}
function resolve(
	path: string,
	c: Call,
	caller: SymbolInfo | undefined,
	pool: Match[],
	deps: Set<string>,
	headers: Set<string>,
	fields: Map<string, Set<string>>,
	partial: Set<string>,
): Resolution {
	const defaults =
		c.arity === undefined
			? []
			: pool
					.filter(
						({ path: file, symbol: s }) =>
							s.kind === "prototype" &&
							(headers.has(file) || file === path) &&
							s.signature.includes("="),
					)
					.map(({ symbol: s }) => ({
						owner: s.owner,
						args: s.signature
							.slice(s.signature.indexOf("(") + 1, s.signature.lastIndexOf(")"))
							.split(","),
					}));
	let possible = pool.filter(
		(m) =>
			(m.path === path || !m.symbol.internal) &&
			(c.arity === undefined ||
				m.symbol.arity === undefined ||
				c.arity === m.symbol.arity ||
				defaults.some(
					(d) =>
						d.owner === m.symbol.owner &&
						d.args.length === m.symbol.arity &&
						d.args.slice(c.arity).every((x) => x.includes("=")),
				)),
	);
	const native = family(path) === "native";
	let owner = caller?.owner;
	if (c.receiver) {
		if (!/^(self|cls|this)$/.test(c.receiver)) {
			const types = fields.get(`${caller?.owner}::${c.receiver}`);
			owner =
				parameterType(caller, c.receiver) ??
				(types?.size === 1 ? [...types][0] : c.receiver);
		}
		possible = possible.filter((m) => owner && m.symbol.owner === owner);
	} else {
		const scoped = possible.filter((m) => owner && m.symbol.owner === owner);
		possible = scoped.length ? scoped : possible.filter((m) => !m.symbol.owner);
	}
	if (c.argument && possible.length > 1) {
		const type = parameterType(caller, c.argument);
		if (type) {
			const typed = possible.filter((m) =>
				m.symbol.signature
					.split("(")[1]
					?.split(")")[0]
					.split(/[^\w]+/)
					.includes(type),
			);
			if (typed.length) possible = typed;
		}
	}
	const local = possible.filter(
		(m) => m.path === path && m.symbol.kind !== "prototype",
	);
	const direct = possible.filter((m) => deps.has(m.path));
	const declared = possible.some(
		(m) =>
			(m.path === path || headers.has(m.path)) && m.symbol.kind === "prototype",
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
	analysis: Snapshot["analysis"] = {},
) {
	const pool = new Map<string, Match[]>(),
		imports = new Map<string, Set<string>>();
	for (const { from, to } of sites) {
		if (!imports.has(from)) imports.set(from, new Set());
		imports.get(from)?.add(to);
	}
	for (const { path, symbols } of units)
		symbols.forEach((symbol, index) => {
			if (symbol.lambda || symbol.kind === "type") return;
			const k = key(path, symbol.name);
			const group = pool.get(k) ?? [];
			group.push({ path, index, symbol });
			pool.set(k, group);
		});
	const locations = new Map<string, Set<string>>();
	for (const { from, line, to } of sites) {
		const k = JSON.stringify([from, line]);
		const paths = locations.get(k) ?? new Set<string>();
		paths.add(to);
		locations.set(k, paths);
	}
	const native = nativeScopes(units, imports);
	const edges: Edge[] = [];
	const byPath = new Map(units.map((u) => [u.path, u]));
	const context = evidence(byPath, sites, analysis);
	const operators = pool.get("native:operator()") ?? [];
	for (const unit of units) {
		const { path, symbols, calls, bindings } = unit;
		const scope = family(path) === "native" ? native(path) : undefined;
		const deps = imports.get(path) ?? new Set<string>();
		const types = receivers(path, byPath, deps, scope);
		const identify = context(unit, types);
		const headers = new Set(deps);
		if (family(path) === "native")
			for (const file of deps)
				for (const to of imports.get(file) ?? []) headers.add(to);
		const fields = new Map<string, Set<string>>();
		for (const f of [path, ...deps])
			for (const field of byPath.get(f)?.fields ?? []) {
				const k = `${field.owner}::${field.name}`;
				const types = fields.get(k) ?? new Set<string>();
				types.add(field.type);
				fields.set(k, types);
			}
		for (const [call, c] of calls.entries()) {
			let callInfo = c,
				visible = deps;
			if (family(path) !== "native") {
				const alias = bindings.find((b) => b.name === (c.receiver ?? c.name));
				visible = new Set<string>();
				if (alias && (alias.original === "*" || !c.receiver)) {
					visible =
						locations.get(JSON.stringify([path, alias.line])) ?? visible;
					callInfo = {
						...c,
						name: alias.original === "*" ? c.name : alias.original,
						receiver: undefined,
					};
				}
			}

			const caller = c.caller === null ? undefined : symbols[c.caller];
			const candidates = pool.get(key(path, callInfo.name)) ?? [];
			const matches =
				callInfo === c ? candidates : candidates.filter((m) => m.path !== path);
			// A typed local overrides a field or parameter with the same spelling.
			const explicit = c.receiverType;
			const primary = resolve(
				path,
				callInfo,
				caller,
				explicit ? matches.filter((m) => m.symbol.owner === explicit) : matches,
				visible,
				headers,
				fields,
				partial,
			);
			const extra =
				primary.confidence === "Unresolved"
					? scope?.fallback(c, caller, matches)
					: undefined;
			const owner = c.receiver ? types.infer(c, caller) : undefined;
			const inferred =
				owner && !extra && primary.confidence === "Unresolved"
					? types.lookup(c, owner, matches)
					: undefined;
			const original = inferred ?? extra ?? primary;
			const existing = classify(path, c, original, owner, types, matches);
			const hint =
				existing === "unknown" &&
				!matches.some((m) => types.visible.has(m.path))
					? identify(c)
					: undefined;
			const added =
				scope &&
				!hint &&
				existing === "unknown" &&
				original.confidence === "Unresolved"
					? callable(path, c, caller, symbols, types, operators)
					: undefined;
			const result = added ?? original;
			const category = added ? "internal" : (hint ?? existing);
			edges.push({ path, call, ...result, category });
		}
	}
	return edges;
}
