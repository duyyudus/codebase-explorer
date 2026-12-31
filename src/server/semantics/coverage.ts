import { family } from "../../symbols";
import type { Category, Edge } from "./edges";
import type { Call, SymbolInfo, Unit } from "./extract";
import type { receivers } from "./receivers";

export type { Category } from "./edges";

// External is a positive identification, never a default for a missing body.
const libc = new Set(
	"printf fprintf snprintf sprintf vfprintf vsnprintf puts fflush fopen fclose fread fwrite malloc calloc realloc free memcpy memmove memset memcmp strlen strcmp strncmp strcpy strncpy strstr strchr abort exit sqrt sqrtf exp expf logf powf fabs fabsf".split(
		" ",
	),
);
export function classify(
	path: string,
	c: Call,
	result: Pick<Edge, "target" | "confidence">,
	owner: string | undefined,
	types: ReturnType<typeof receivers>,
	pool: { path: string; symbol: SymbolInfo }[],
): Category {
	if (result.target) return "internal";
	if (family(path) === "native") {
		if (!c.receiver && (types.macros.get(c.name) ?? Infinity) <= c.line)
			return "macro";
		if (
			c.receiver === "std" ||
			(c.receiver && /^std(?:::\w+)+$/.test(c.receiver)) ||
			owner?.startsWith("std::")
		)
			return "external";
		if (
			!c.receiver &&
			!c.shadowed &&
			!pool.length &&
			(libc.has(c.name) ||
				/^cl(?:SetKernelArg|EnqueueNDRangeKernel|CreateBuffer|ReleaseMemObject|Finish|EnqueueReadBuffer|EnqueueWriteBuffer)$/.test(
					c.name,
				))
		)
			return "external";
	}
	if (result.confidence === "Ambiguous") return "internal";
	if (
		(owner || !c.receiver) &&
		pool.some(
			(m) =>
				m.symbol.owner === owner &&
				types.visible.has(m.path) &&
				m.symbol.kind !== "prototype",
		)
	)
		return "internal";
	return "unknown";
}

// A matching name alone is never sufficient evidence for a call edge.
export function callCoverage(units: Unit[], edges: Edge[]) {
	const paths = new Map(units.map((u) => [u.path, u]));
	const names = new Set<string>();
	for (const u of units)
		for (const s of u.symbols)
			if (s.kind === "function" || s.kind === "method")
				names.add(`${family(u.path)}:${s.name}`);
	const categories = { internal: 0, external: 0, macro: 0, unknown: 0 };
	const counts = {
		resolved: 0,
		probable: 0,
		ambiguous: 0,
		noSameNameBody: 0,
		unresolvedQualified: 0,
		unresolvedPlain: 0,
	};
	for (const e of edges) {
		categories[e.category]++;
		if (e.confidence === "Resolved") counts.resolved++;
		else if (e.confidence === "Probable") counts.probable++;
		else if (e.confidence === "Ambiguous") counts.ambiguous++;
		else {
			const c = paths.get(e.path)?.calls[e.call];
			if (!c || !names.has(`${family(e.path)}:${c.name}`))
				counts.noSameNameBody++;
			else if (c.receiver) counts.unresolvedQualified++;
			else counts.unresolvedPlain++;
		}
	}
	const linked = counts.resolved + counts.probable;
	return {
		...counts,
		categories,
		internalLinked: linked,
		internalUnlinked: categories.internal - linked,
		allCallLinkRate: edges.length ? linked / edges.length : null,
		internalLinkRate: categories.internal ? linked / categories.internal : null,
	};
}
