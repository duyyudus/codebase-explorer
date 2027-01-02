import type { Guide, Workflow } from "../../guide";

function terms(text: string) {
	return (
		text
			.replace(/([a-z])([A-Z])/g, "$1 $2")
			.toLowerCase()
			.match(/[\p{L}\p{N}]+/gu)
			?.filter((t) => t.length >= 4)
			.map((t) => t.replace(/([^s])s$/, "$1")) ?? []
	);
}

// Mounted collection roots have no resource name in the relative URL.
// Require corroboration from the handler, its module and the README. Only
// local counts are retained. No new paragraphs go to the model.
export function markRouteTopics(guide: Guide, readme: string) {
	if (!guide.purpose) return;
	const roots = guide.workflows?.filter(
		(w) => w.entry.router && /^(GET|POST) \/$/.test(w.entry.label),
	);
	if (!roots?.length) return;
	const paragraphs = new Map<string, number>();
	const start = guide.purpose.line - 1;
	const section = readme
		.split(/\r?\n/)
		.slice(start, start + 32)
		.join("\n")
		.slice(0, 2000)
		.split(/^[ \t]*(?:#|~~~|```)/m, 1)[0];
	for (const paragraph of section.split(/\n\s*\n/)) {
		const prose = paragraph.replace(
			/!\[[^\]]*\]\([^)]*\)|https?:\/\/\S+|`[^`]*`/g,
			" ",
		);
		for (const term of new Set(terms(prose)))
			paragraphs.set(term, (paragraphs.get(term) ?? 0) + 1);
	}
	const methods = new Map<string, Set<string>>();
	const key = (w: Workflow) => JSON.stringify([w.entry.path, w.entry.router]);
	for (const w of roots) {
		const id = key(w);
		const verbs = methods.get(id) ?? new Set<string>();
		verbs.add(w.entry.label);
		methods.set(id, verbs);
	}
	for (const w of roots) {
		const parts = w.entry.path
			.replace(/\.\w+$/, "")
			.split("/")
			.slice(-2);
		const title = new Set(terms(w.title));
		let count = 0;
		// A mention of "book" alone does not describe the module "book_reviews".
		for (const segment of parts) {
			const words = terms(segment);
			if (
				!words.length ||
				!words.every((t) => title.has(t) && paragraphs.has(t))
			)
				continue;
			count = Math.max(
				count,
				Math.min(...words.map((t) => paragraphs.get(t) ?? 0)),
			);
		}
		const paired = methods.get(key(w))?.size === 2;
		if (count && (paired || count >= 2))
			w.overviewResource = { mentions: count, paired };
	}
}
