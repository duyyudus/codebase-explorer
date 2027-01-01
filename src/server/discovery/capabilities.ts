import type { Workflow } from "../../guide";

const patterns: [RegExp, string][] = [
	[
		/\b(health|ping|debug|bench|test|stats|trace|diagnostics|simulator)\b/,
		"Diagnostics",
	],
	[/\b(attachments?|documents?|uploads?|files?)\b/, "Files and attachments"],
	[
		/\b(messages?|reply|regenerate|stream|generate|completion|stop)\b/,
		"Messages and replies",
	],
	[/\b(chats?|conversations?|history)\b/, "Conversations"],
	[/\b(endpoints?|models?)\b/, "Model configuration"],
	[/\b(settings|preferences|keys)\b/, "Settings"],
	[/\b(import|export|backup)\b/, "Import and export"],
	[/\b(server|serve|hosting)\b/, "Serving"],
	[/\b(convert|conversion|quantize|quantization|gguf)\b/, "Model preparation"],
	[/\b(tokenize|tokens?|vocab)\b/, "Tokenization"],
	[/\b(sampler|sample|sampling)\b/, "Sampling"],
	[/\b(decode|encode|inference|predict|embedding)\b/, "Inference"],
	[/\b(load|init|initialize)\b/, "Initialization"],
];
export function capability(w: Workflow) {
	const { path, label } = w.entry;
	const words = w.title.toLowerCase().replace(/[-_./]/g, " ");
	if (label.startsWith("CLI") && !/\bconvert\b/.test(words)) return "Startup";
	if (w.internal && /\b(load|init|initialize)\b/.test(words))
		return "Initialization";
	const match = patterns.find(([pattern]) => pattern.test(words));
	if (match) return match[1];
	if (/\/(simple|basic|minimal)\./.test(path)) return "Getting started";
	const parts = path.split("/");
	const resource = label.match(/^[A-Z]+ \/([\w-]+)/)?.[1];
	const fallback = resource ?? parts.at(-2) ?? "Other";
	return (
		fallback.charAt(0).toUpperCase() + fallback.slice(1).replaceAll("_", " ")
	);
}
// Promote distinct linked operations, keeping the original call site as provenance.
export function operations(list: Workflow[]) {
	const seen = new Set(list.map((w) => w.entry.path + ":" + w.entry.line));
	const out: Workflow[] = [];
	for (const parent of list) {
		for (const s of parent.steps) {
			if (!s.via || s.path === s.via.path) continue;
			const name = s.label.split(" · ").at(-1) ?? "";
			if (
				!/(^|_)(load|init|initialize|decode|encode|tokenize|sample|stream|extract|generate|predict|quantize|run_reply)(_|$)/i.test(
					name,
				) ||
				/default|params|helper|config|free|backend|_internal/i.test(name)
			)
				continue;
			const key = s.path + ":" + s.line;
			if (seen.has(key)) continue;
			seen.add(key);
			const title = name.replaceAll("_", " ").trim();
			out.push({
				entry: s,
				internal: true,
				title: title.charAt(0).toUpperCase() + title.slice(1),
				reason: "Called from " + s.via.label + " · " + parent.title,
				steps: [s],
			});
			if (out.length >= 64) return out;
		}
	}
	return out;
}
