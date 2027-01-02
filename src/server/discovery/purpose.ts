import type { Guide } from "../../guide";

// Retain evidence categories only. The README remains local.
const singular = (w: string) =>
	w.replace(/ies$/, "y").replace(/([^s])s$/, "$1");
const words = (text: string) =>
	text
		.replace(/([a-z])([A-Z])/g, "$1 $2")
		.toLowerCase()
		.match(/[\p{L}\p{N}]+/gu)
		?.filter((w) => w.length >= 4)
		.map(singular) ?? [];
function examples(body: string) {
	const calls = new Set<string>(),
		members = new Set<string>(),
		receivers = new Map<string, string>();
	let fence = "";
	const narrative: string[] = [];
	for (const line of body.split(/\r?\n/)) {
		const marker = line.trimStart().match(/^`{3,}|^~{3,}/)?.[0];
		if (marker) {
			if (!fence || marker === fence) {
				fence = fence ? "" : marker;
				receivers.clear();
			}
			continue;
		}
		if (!fence && !/^(?: {4}|>>> )/.test(line)) {
			narrative.push(line);
			continue;
		}
		const code = line.replace(/"[^"]*"|'[^']*'|#.*/g, " ");
		const binding = code.match(/^\s*(\w+)\s*=\s*(?:\w+\.)*([A-Z]\w*)\(/);
		const assigned = code.match(/^\s*(\w+)\s*=/)?.[1];
		if (assigned) receivers.delete(assigned);
		if (binding) receivers.set(binding[1], binding[2]);
		for (const m of code.matchAll(/\b([A-Za-z_]\w*(?:\.\w+)*)\s*\(/g)) {
			if (/(?:def|class|function)\s+$/.test(code.slice(0, m.index))) continue;
			const parts = m[1].split("."),
				name = parts.pop();
			if (!name) continue;
			calls.add(name);
			const object = parts.pop();
			if (object) {
				members.add((receivers.get(object) ?? object) + "." + name);
				members.add(object + "." + name);
			}
		}
	}
	return { calls, members, narrative: narrative.join("\n") };
}

export function hasApplicationEntry(list: NonNullable<Guide["workflows"]>) {
	return list.some(
		(w) =>
			!/(^|\/)(?:docs?(?:_src)?|examples?|tutorials?)\//i.test(w.entry.path) &&
			(w.entry.router ||
				(w.entry.label.endsWith("· executable") &&
					!w.entry.path.endsWith(".py"))),
	);
}
export function markPurpose(guide: Guide, body: string) {
	const list = guide.workflows ?? [];
	const { calls, members, narrative } = examples(body);
	const service = hasApplicationEntry(list);
	const summary = new Set(
		words(
			(guide.purpose?.text ?? "") +
				" " +
				narrative.slice(0, 1500).replace(/<[^>]+>|https?:\/\/\S+/g, " "),
		),
	);
	const mentions = new Map<string, number>();
	const prose = narrative
		.slice(0, 6000)
		.replace(/<[^>]+>|https?:\/\/\S+|\]\([^)]+\)/g, " ");
	for (const word of words(prose))
		mentions.set(word, (mentions.get(word) ?? 0) + 1);
	const salient = (term: string) =>
		summary.has(term) && (mentions.get(term) ?? 0) >= 2;
	for (const w of list) {
		if (w.purposeSignal) delete w.purposeSignal;
		const label = w.entry.label;
		const api = label.startsWith("Public API · ");
		const registered =
			label.startsWith("API route · ") || label.startsWith("URL pattern · ");
		const http = !!w.entry.router;
		if (!api && !registered && !http) continue;
		const symbol = label.split(" · ").at(-1) ?? "";
		const [owner, method] = symbol.split(".");
		const action = http
			? w.title.toLowerCase().replaceAll(" ", "_")
			: (method ?? owner);
		if (api && service) continue;
		const [verb, ...object] = action.split("_");
		// A client call like orchard.pick() can corroborate a pick_orchard handler.
		const resource = object.join("_");
		const direct = http
			? resource.length > 0 &&
				(members.has(resource + "." + verb) ||
					members.has(singular(resource) + "." + verb))
			: api && method
				? members.has(symbol)
				: calls.has(action);
		const instance = api && !!method && calls.has(owner);
		const nouns = words(action);
		const topic = !http && nouns.length && nouns.every(salient);
		const endpoint =
			w.resource?.name ?? label.split(" ")[1]?.replace(/^\//, "");
		const mainResource =
			http &&
			endpoint &&
			action === endpoint &&
			action.length >= 4 &&
			(mentions.get(action) ?? 0) >= 2 &&
			!w.resource?.restricted &&
			/^(GET|POST) /.test(label);
		const ownerTerms = api && method ? words(owner) : [];
		const subject = ownerTerms.length && ownerTerms.every(salient);
		if (mainResource) w.purposeSignal = "operation";
		else if (direct) w.purposeSignal = "example";
		else if (api && method && calls.has(method) && method.length > 4)
			w.purposeSignal = "method";
		else if (instance) w.purposeSignal = "constructor";
		else if (subject) w.purposeSignal = "interface";
		else if (topic) w.purposeSignal = "topic";
	}
}
export const purposeEvidence = {
	operation: [3, "Named endpoint in README overview"],
	method: [0.75, "Method name in README example"],
	example: [3, "Matches a README example"],
	constructor: [1.25, "Class used in README example"],
	interface: [1, "Class matches project overview"],
	topic: [0.75, "Action matches project overview"],
} as const;
