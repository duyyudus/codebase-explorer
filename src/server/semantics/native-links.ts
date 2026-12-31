import type { Match, Resolution } from "./edges";
import type { Call, SymbolInfo, Unit } from "./extract";

type Base = { path: string; base?: string };
export function nativeScopes(units: Unit[], imports: Map<string, Set<string>>) {
	const members = new Map<string, Set<string>>();
	const bases = new Map<string, Base[]>();
	for (const u of units) {
		for (const field of u.fields) {
			const names = members.get(field.owner) ?? new Set<string>();
			names.add(field.name);
			members.set(field.owner, names);
		}
		for (const s of u.symbols) {
			if (s.kind !== "type" || !/^(struct|class) \w+\s*:/.test(s.signature))
				continue;
			const owner = s.owner ? [s.owner, s.name].join("::") : s.name;
			const group = bases.get(owner) ?? [];
			// Keep multiple inheritance or computed base expressions as a stop signal.
			const base = s.signature.match(
				/^\w+\s+\w+\s*:\s*(?:public\s+)?(\w+(?:::\w+)*)$/,
			)?.[1];
			group.push({ path: u.path, base });
			bases.set(owner, group);
		}
	}
	return (path: string) => {
		const visible = new Set([path]);
		for (const file of visible)
			for (const next of imports.get(file) ?? [])
				if (/\.(?:h|hpp|hh|hxx|cuh|inl|inc)$/i.test(next)) visible.add(next);
		const cache = new Map<string, string | null | undefined>();
		function parent(owner: string) {
			if (cache.has(owner)) return cache.get(owner);
			const matches = bases.get(owner)?.filter((b) => visible.has(b.path));
			const base = !matches?.length
				? undefined
				: matches.length === 1
					? (matches[0].base ?? null)
					: null;
			cache.set(owner, base);
			return base;
		}
		const fallback = (
			c: Call,
			caller: SymbolInfo | undefined,
			pool: Match[],
		): Resolution | undefined => {
			if (
				c.shadowed ||
				!pool.length ||
				c.arity === undefined ||
				(c.receiver && c.receiver !== "this")
			)
				return;
			if (
				caller?.signature.split(/[(),]/).some(
					(x) =>
						x
							.trim()
							.split(/[\s*&]+/)
							.at(-1) === c.name,
				)
			)
				return;
			let owner = caller?.owner?.replace(/<[\w ,]+>/g, "");
			const seen = new Set<string>();
			while (owner) {
				if (members.get(owner)?.has(c.name) || seen.has(owner)) return;
				seen.add(owner);
				if (pool.some((m) => m.symbol.owner === owner && visible.has(m.path))) {
					if (seen.size === 1) return;
					break;
				}
				const next = parent(owner);
				if (next === null) return;
				owner = next;
			}
			if (!owner && c.receiver) return;
			const group = pool.filter((m) => m.symbol.owner === owner);
			const declarations = group.filter((m) => visible.has(m.path));
			if (
				!declarations.length ||
				(!owner && declarations.some((m) => m.path === path))
			)
				return;
			const compatible = declarations.filter((m) => m.symbol.arity === c.arity);
			if (
				!compatible.length ||
				declarations.some((m) => m.symbol.arity === undefined)
			)
				return;
			if (
				group.some(
					(m) =>
						m.symbol.kind !== "prototype" &&
						m.symbol.arity === undefined &&
						!m.symbol.internal,
				)
			)
				return;
			const bodies = group.filter(
				(m) =>
					m.symbol.kind !== "prototype" &&
					m.symbol.arity === c.arity &&
					(!m.symbol.internal || visible.has(m.path)),
			);
			if (bodies.length !== 1) return;
			const hit = bodies[0];
			if (compatible.filter((m) => m.symbol.kind === "prototype").length > 1)
				return;
			if (
				!visible.has(hit.path) &&
				!compatible.some(
					(m) => m.symbol.kind === "prototype" && !m.symbol.internal,
				)
			)
				return;
			return {
				confidence: "Probable",
				target: { path: hit.path, index: hit.index },
				reason: owner
					? "Inherited method with visible declaration and matching arity"
					: "Transitive header with matching arity",
			};
		};
		return { fallback, visible, parent };
	};
}
