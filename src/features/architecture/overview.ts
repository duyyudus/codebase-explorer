import type { Overview } from "../../guide";
import type { Explanation } from "../../intelligence";
export function overview(result: Explanation, model: string): Overview {
	const compact = (e: Explanation) => ({
		summary: e.summary,
		citations: e.citations.map((c) => ({
			path: c.path,
			line: c.line,
			label: c.kind,
		})),
	});
	const packages: Overview["packages"] = [];
	function visit(e: Explanation) {
		if (e.subject?.startsWith("Package · "))
			packages.push({
				name: e.subject.slice("Package · ".length),
				...compact(e),
			});
		for (const child of e.children ?? []) visit(child);
	}
	visit(result);
	return { model, ...compact(result), packages };
}
