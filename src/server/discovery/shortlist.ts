import type { Guide, Workflow } from "../../guide";
import { signals } from "./signals";

const budget = 13700;
const api = "Public API · ";

function routeText({ entry: e }: Workflow) {
	if (!e.router && !/^[A-Z]+ \//.test(e.label)) return;
	const path =
		e.routePaths?.length === 1
			? e.routePaths[0]
			: (e.routeSuffix ?? e.label.split(" ")[1] ?? "");
	return e.label.split(" ")[0] + " " + path.slice(0, 85);
}
const evidenceText = (w: Workflow) =>
	[
		w.purposeSignal,
		w.documented && "README",
		w.readmeRoute && "example route",
		w.resource?.mentioned && "README resource",
		w.resource?.restricted && "admin",
	]
		.filter(Boolean)
		.join(" ");
const size = (value: unknown) => Buffer.byteLength(JSON.stringify(value)) + 1;

// Static suggestions first, then evidence with diminishing credit per file.
function prioritize(guide: Guide, facts: ReturnType<typeof signals>) {
	const groups = new Map<string, number>();
	const evidence = (guide.workflows ?? [])
		.map((w, i) => {
			const e = w.entry;
			const family = e.path + "#" + (w.resource?.name ?? "");
			const f = facts[i];
			const score =
				Number(!!w.purposeSignal) * 5 +
				Number(!!w.documented || !!w.readmeRoute) * 3 +
				Number(!!w.resource?.mentioned) +
				Number(f.kind === "matched request") +
				Number(/^POST |^Public API · |^CLI /.test(e.label)) +
				Math.min(1, (w.handlerCalls ?? f.sites.size) / 10) -
				Number(
					/(^|\/)(tests?|examples?|docs?(?:_src)?|benchmarks?)\//i.test(e.path),
				) *
					3 -
				Number(!!w.resource?.restricted) * 2;
			return { i, family, score };
		})
		.sort((a, b) => b.score - a.score || a.i - b.i);
	for (const item of evidence) {
		const count = groups.get(item.family) ?? 0;
		groups.set(item.family, count + 1);
		item.score -= Math.log2(count + 1) * 0.65;
	}
	return new Set([
		...(guide.recommendations ?? []).map((r) => r.index),
		...evidence.sort((a, b) => b.score - a.score).map((r) => r.i),
	]);
}

// Write each location and class once, so about twice as many actions of a large
// catalog fit in the same prompt. Aliased routes to one handler share a row.
function grouped(
	list: Workflow[],
	facts: ReturnType<typeof signals>,
	order: Set<number>,
) {
	const ids = new Map<string, number>();
	const groups = new Map<string, unknown[]>();
	const handlers = new Set<string>();
	let remaining = budget;
	for (const i of order) {
		const w = list[i],
			e = w.entry,
			handler = e.path + ":" + e.line;
		if (handlers.has(handler)) continue;
		const [owner, method] = e.label.startsWith(api)
			? e.label.slice(api.length).split(".")
			: [];
		const location = e.path.slice(-84) + (method ? " " + owner : "");
		const kind = facts[i].kind;
		const key = String(ids.size + 1);
		const row: (string | number)[] = [
			key,
			(method ?? owner ?? w.title).trim().slice(0, 85) || "Unnamed",
			facts[i].sites.size,
			[kind !== "entry" && kind !== "route" && kind, evidenceText(w)]
				.filter(Boolean)
				.join(" "),
		];
		const route = routeText(w);
		if (route) row.push(route);
		else if (!row[3]) row.pop();
		const group = groups.get(location);
		const cost = size(row) + (group ? 0 : size([location]));
		if (cost > remaining || ids.size >= 256) break;
		remaining -= cost;
		handlers.add(handler);
		if (group) group.push(row);
		else groups.set(location, [location, row]);
		ids.set(key, i);
	}
	return { ids, groups: [...groups.values()] };
}

export function shortlist(guide: Guide) {
	const list = guide.workflows ?? [],
		facts = signals(guide),
		order = prioritize(guide, facts);
	const ids = new Map<string, number>(),
		rows = [];
	const description = guide.purpose?.text.slice(0, 300);
	let remaining = budget;
	for (const i of order) {
		const w = list[i],
			e = w.entry,
			f = facts[i],
			key = String(ids.size + 1);
		const route = routeText(w);
		const row = [
			key,
			w.title.trim().slice(0, 85) || "Unnamed",
			e.path.slice(-84) + ":" + e.line,
			f.kind,
			f.sites.size,
			evidenceText(w),
			...(route === undefined ? [] : [route]),
		];
		const cost = size(row);
		if (cost > remaining || ids.size >= 128) {
			const compact = grouped(list, facts, order);
			return {
				ids: compact.ids,
				compact: true,
				prompt: JSON.stringify({ description, groups: compact.groups }),
			};
		}
		remaining -= cost;
		rows.push(row);
		ids.set(key, i);
	}
	return { ids, compact: false, prompt: JSON.stringify({ description, rows }) };
}
