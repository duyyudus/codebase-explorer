import { family } from "../../symbols";
import type { Match, Resolution } from "./edges";
import type { Call, SymbolInfo, Unit } from "./extract";
import type { nativeScopes } from "./native-links";

type Native = ReturnType<ReturnType<typeof nativeScopes>>;
export function receivers(
	path: string,
	units: Map<string, Unit>,
	deps: Set<string>,
	scope?: Native,
) {
	const visible = scope?.visible ?? new Set([path, ...deps]);
	const unitBindings = units.get(path)?.bindings ?? [];
	const python = family(path) === "python";
	const fields = new Map<string, Set<string>>();
	const classes = new Map<string, { path: string; base?: string }[]>();
	const macros = new Map<string, number>();
	for (const file of visible) {
		const unit = units.get(file);
		if (!unit) continue;
		if (scope) {
			for (const m of unit.macros)
				if (!m.alias && !m.undef)
					macros.set(
						m.name,
						Math.min(
							macros.get(m.name) ?? Infinity,
							file === path ? m.line : 0,
						),
					);
			for (const f of unit.fields) {
				const key = `${f.owner}::${f.name}`;
				const types = fields.get(key) ?? new Set<string>();
				types.add(f.type);
				fields.set(key, types);
			}
		} else
			for (const s of unit.symbols) {
				if (s.kind !== "type" || s.owner) continue;
				const group = classes.get(s.name) ?? [];
				group.push({
					path: file,
					base: python
						? s.signature.match(/^class\s+\w+\(\s*(\w+)\s*\)/)?.[1]
						: undefined,
				});
				classes.set(s.name, group);
			}
	}
	for (const m of units.get(path)?.macros ?? []) {
		if (
			m.alias &&
			(macros.get(m.alias) ?? Infinity) <= m.line &&
			!units.get(path)?.macros.some((x) => x.name === m.name && x.undef)
		)
			macros.set(m.name, m.line);
	}
	function base(owner: string) {
		if (scope) return scope.parent(owner) ?? undefined;
		const list = classes.get(owner);
		return list?.length === 1 ? list[0].base : undefined;
	}
	function infer(c: Call, caller?: SymbolInfo) {
		const r = c.receiver;
		if (!r || c.receiverType === null) return;
		if (c.receiverType) return c.receiverType;
		let owner = caller?.owner?.replace(/<[\w ,]+>/g, "");
		if ((scope && r === "this") || (python && (r === "self" || r === "cls")))
			return owner;
		if (python && r === "super()" && owner) return base(owner);
		if (!scope) {
			const named = unitBindings.find(
				(b) => b.name === r && b.original !== "*",
			);
			if (named) return named.original;
			const entries = classes.get(r);
			return entries?.length === 1 && entries[0].path === path ? r : undefined;
		}
		const seen = new Set<string>();
		while (owner && !seen.has(owner)) {
			seen.add(owner);
			const types = fields.get(`${owner}::${r}`);
			if (types) return types.size === 1 ? [...types][0] : undefined;
			owner = base(owner);
		}
	}
	function lookup(
		c: Call,
		owner: string,
		pool: Match[],
	): Resolution | undefined {
		const seen = new Set<string>();
		let type: string | undefined = owner;
		while (type && !seen.has(type)) {
			seen.add(type);
			const group = pool.filter((m) => m.symbol.owner === type);
			const declared = group.filter((m) => visible.has(m.path));
			if (declared.length) {
				if (!scope) {
					const types = classes.get(type);
					if (types?.length !== 1 || types[0].path !== declared[0].path) return;
					if (
						type === owner &&
						types[0].path !== path &&
						c.receiver !== "super()" &&
						!unitBindings.some((b) => b.original === owner)
					)
						return;
				}
				const compatible = (m: Match) =>
					python || (c.arity !== undefined && m.symbol.arity === c.arity);
				const bodies = group.filter(
					(m) =>
						m.symbol.kind !== "prototype" &&
						(scope
							? !m.symbol.internal || visible.has(m.path)
							: visible.has(m.path)),
				);
				if (!python && group.some((m) => m.symbol.arity === undefined)) return;
				const hits = bodies.filter(compatible);
				if (
					hits.length !== 1 ||
					!declared.some(compatible) ||
					declared.filter((m) => m.symbol.kind === "prototype" && compatible(m))
						.length > 1
				)
					return;
				const hit = hits[0];
				if (
					hit.symbol.signature.startsWith("virtual ") ||
					declared.some((m) =>
						/\b(virtual|override)\b/.test(m.symbol.signature),
					)
				)
					return;
				return {
					target: { path: hit.path, index: hit.index },
					confidence: "Probable",
					reason: `Receiver type ${owner}${type === owner ? "" : ` via ${type}`}`,
				};
			}
			type = base(type);
		}
	}
	return { infer, lookup, macros, visible };
}
