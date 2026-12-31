import { family } from "../../symbols";
import type { Unit } from "./extract";
import type { Edge, Ref } from "./link";

export function group(path: string) {
	return path.includes("/") ? path.split("/")[0] : ".";
}
export function interfaces(units: Unit[], edges: Edge[]) {
	const external = new Map<string, Set<number>>();
	const crossings: number[] = [];
	for (const [i, { target, path }] of edges.entries()) {
		if (!target || group(target.path) === group(path)) continue;
		crossings.push(i);
		const ids = external.get(target.path) ?? new Set<number>();
		ids.add(target.index);
		external.set(target.path, ids);
	}
	const api: (Ref & { evidence: string[] })[] = [];
	for (const { path, symbols } of units) {
		for (const [index, s] of symbols.entries()) {
			const evidence: string[] = [];
			if (s.exported) evidence.push("Explicit export");
			if (!s.internal && !s.owner && /\.(h|hh|hpp|hxx|cuh)$/i.test(path))
				evidence.push("Header declaration");
			if (family(path) === "python" && !s.owner && !s.name.startsWith("_"))
				evidence.push("Python naming convention");
			if (external.get(path)?.has(index)) evidence.push("Cross-package caller");
			if (evidence.length) api.push({ path, index, evidence });
		}
	}
	return { api, crossings };
}
