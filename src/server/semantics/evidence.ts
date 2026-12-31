import type { Site } from "../../graph/dependencies";
import type { Snapshot } from "../../index-model";
import { family } from "../../symbols";
import type { Call, Unit } from "./extract";
import type { receivers } from "./receivers";

type Analysis = Snapshot["analysis"];
const builtins = new Set(
	"len super print range isinstance enumerate sorted zip getattr setattr hasattr issubclass iter next reversed frozenset str int float bool tuple list dict bytes bytearray set sum min max any all map filter abs repr open ValueError RuntimeError TypeError KeyError NotImplementedError Exception AssertionError".split(
		" ",
	),
);
const libraries =
	/^(?:vitest|@testing-library\/[\w-]+|node:\w+|pytest|numpy|torch|json|re|os|sys|pathlib|math|enum|logging|typing|collections|itertools|functools|dataclasses|struct|argparse|subprocess|time|asyncio|tempfile|shutil|unittest|requests)(?:\.|$)/;
export function evidence(
	units: Map<string, Unit>,
	sites: Site[],
	analysis: Analysis,
) {
	const parents = new Map<string, Site[]>();
	const local = new Map<string, Set<number>>();
	for (const s of sites) {
		const group = parents.get(s.to) ?? [];
		group.push(s);
		parents.set(s.to, group);
		const lines = local.get(s.from) ?? new Set<number>();
		lines.add(s.line);
		local.set(s.from, lines);
	}
	return (unit: Unit, types: ReturnType<typeof receivers>) => {
		const path = unit.path;
		const lang = family(path);
		const headers = new Set<string>(),
			external = new Set<string>();
		const inherited = new Set<string>();
		if (lang === "native") {
			for (const file of types.visible)
				for (const i of analysis[file]?.imports ?? [])
					if (i.module && !local.get(file)?.has(i.line))
						headers.add(i.module.split("/").at(-1) ?? "");
			// Include fragments can be compiled with a caller-defined macro. Require agreement at every indexed inclusion.
			if (/\.(?:h|hh|hpp|inc|inl|cuh)$/.test(path)) {
				const sources = parents.get(path) ?? [];
				for (const [i, site] of sources.entries()) {
					const active = new Set<string>();
					for (const m of units.get(site.from)?.macros ?? []) {
						if (m.line >= site.line) break;
						if (m.undef || m.alias) active.delete(m.name);
						else active.add(m.name);
					}
					if (i === 0) for (const name of active) inherited.add(name);
					else
						for (const name of inherited)
							if (!active.has(name)) inherited.delete(name);
					if (!inherited.size) break;
				}
			}
		} else {
			const imports = analysis[path]?.imports ?? [];
			for (const b of unit.bindings) {
				const matches = imports.filter((i) => i.line === b.line);
				if (
					matches.length === 1 &&
					libraries.test(
						matches[0].module ??
							(lang === "python" && matches[0].names.length === 1
								? matches[0].names[0]
								: ""),
					) &&
					!local.get(path)?.has(b.line)
				)
					external.add(b.name);
			}
		}
		const defined = new Set(unit.symbols.map((s) => s.name));
		const bound = new Set(unit.bindings.map((b) => b.name));
		const masked = new Set(unit.masked);
		return (c: Call) => {
			const name = c.name;
			if (
				c.bound ||
				c.shadowed ||
				c.receiverType !== undefined ||
				defined.has(c.receiver ?? name)
			)
				return;
			if (lang !== "native") {
				const root = c.receiver?.split(/[.(]/)[0] ?? name;
				if (masked.has(root)) return;
				if (
					external.has(root) &&
					(!c.receiver?.includes("(") || /^expect\(/.test(c.receiver))
				)
					return "external";
				if (bound.has(root)) return;
				if (lang === "python" && !c.receiver && builtins.has(name))
					return "external";
				if (
					lang === "web" &&
					c.receiver &&
					/^(Math|JSON|Object|Array|Number|String|console|Promise|Reflect)$/.test(
						c.receiver,
					)
				)
					return "external";
				return;
			}
			if (
				c.receiver ||
				unit.macros.some((m) => m.name === name && m.undef && m.line <= c.line)
			)
				return;
			if (
				inherited.has(name) &&
				!unit.macros.some((m) => m.name === name && m.line <= c.line)
			)
				return "macro";
			if (
				name === "assert" &&
				(headers.has("assert.h") || headers.has("cassert"))
			)
				return "macro";
			if (
				/^_mm(?:256|512)?_/.test(name) &&
				(headers.has("immintrin.h") || headers.has("x86intrin.h"))
			)
				return "external";
			if (
				/^Q6_\w+_/.test(name) &&
				(headers.has("hexagon_protos.h") || headers.has("hvx_hexagon_protos.h"))
			)
				return "external";
			if (
				/^cl(?:Create|Release|Retain|Enqueue|Get|Build|Set|Wait)[A-Z]/.test(
					name,
				) &&
				(headers.has("cl.h") || headers.has("opencl.h"))
			)
				return "external";
		};
	};
}
