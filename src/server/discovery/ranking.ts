import { componentName, type Guide, type Workflow } from "../../guide";

const tokens = (s: string) =>
	new Set(
		s
			.toLowerCase()
			.split(/[^a-z0-9]+/)
			.filter(
				(x) =>
					x.length >= 3 &&
					!/^(the|and|for|api|from|with|get|post|put|cli|main|executable)$/.test(
						x,
					),
			),
	);
function assess(
	w: Workflow,
	guide: Guide,
	common: Set<string>,
	uses: Map<string, number>,
) {
	const { path, label } = w.entry;
	const words = w.title.toLowerCase().replace(/[-_]/g, " ");
	const cli = label.startsWith("CLI");
	const sample = /\/(simple|minimal|basic)\./.test(path);
	const stream = w.steps[0]?.label.includes("SSE client");
	const client = w.reason.startsWith("Matched");
	const executable = label.endsWith("· executable");
	const linked = w.steps.filter((s) => s.via);
	const groups = new Set(
		w.steps.map((s) => guide.roles?.[s.path] ?? componentName(s.path)),
	);
	const goal = tokens(guide.purpose?.text ?? "");
	const relevant = [...tokens(words + " " + w.capability)].some(
		(x) => goal.has(x) && !common.has(x),
	);
	const reach = w.internal ? (uses.get(path + ":" + w.entry.line) ?? 0) : 0;
	const action =
		/\b(send|generate|regenerate|upload|create|load|init|decode|sample|tokenize|convert|quantize|server|serve|predict|stream|build|start)\b/.test(
			words,
		);
	const diagnostic =
		w.capability === "Diagnostics" ||
		/\b(check|probe|delete|clear|debug|test|bench|stats|hash|ping)\b/.test(
			words,
		);
	const purpose = Math.min(
		25,
		(relevant ? 12 : 0) +
			(action ? 13 : 0) +
			(sample || cli || stream ? 25 : 0) +
			Math.min(15, reach * 4),
	);
	const user =
		cli || stream || sample
			? 20
			: client
				? 18
				: executable
					? 16
					: w.internal
						? Math.min(18, 9 + reach * 2)
						: 12;
	const interaction = Math.min(
		20,
		(groups.size - 1) * 5 + Math.min(10, reach * 3) + (sample ? 10 : 0),
	);
	const significance = Math.min(15, linked.length * 3);
	const confidence =
		cli || client || executable
			? 10
			: w.entry.label.startsWith("Resolved")
				? 8
				: 5;
	const penalty =
		(w.internal && /^(common|util|helper)\b/.test(words) ? 12 : 0) +
		(diagnostic ? 40 : 0) +
		(w.steps.length < 2 ? 20 : 0) +
		(/^(get|list|read) /.test(words) ? 8 : 0);
	const why = [
		sample
			? "Minimal example"
			: cli
				? "Declared command"
				: stream
					? "Streaming request"
					: client
						? "Client and handler"
						: w.internal
							? "Linked operation"
							: executable
								? "Executable"
								: "Entry point",
		groups.size + (groups.size === 1 ? " group" : " groups"),
		linked.length + " calls",
	];
	if (reach) why.push(reach + " entry paths");
	if (relevant) why.push("README terms");
	return {
		base: purpose + user + interaction + significance + confidence - penalty,
		why: why.join(" · "),
		sites: new Set(linked.map((s) => s.path + ":" + s.line)),
		group: w.capability ?? "Other",
	};
}
export function rank(guide: Guide) {
	const list = guide.workflows ?? [];
	const counts = new Map<string, number>(),
		uses = new Map<string, number>();
	for (const w of list) {
		for (const word of tokens(w.title))
			counts.set(word, (counts.get(word) ?? 0) + 1);
		if (!w.internal)
			for (const location of new Set(w.steps.map((s) => s.path + ":" + s.line)))
				uses.set(location, (uses.get(location) ?? 0) + 1);
	}
	const common = new Set(
		[...counts].filter(([, n]) => n > list.length / 2).map(([word]) => word),
	);
	const pool = list.map((w, index) => ({
		...assess(w, guide, common, uses),
		index,
	}));
	const chosen: typeof pool = [];
	const output = [];
	while (pool.length && chosen.length < 8) {
		const scored = pool
			.map((item) => {
				let overlap = 0,
					repeats = 0;
				for (const prev of chosen) {
					if (prev.group === item.group) repeats++;
					if (
						Boolean(list[prev.index].internal) !==
						Boolean(list[item.index].internal)
					)
						continue;
					let shared = 0;
					for (const site of item.sites) if (prev.sites.has(site)) shared++;
					overlap = Math.max(
						overlap,
						shared / Math.max(1, Math.min(prev.sites.size, item.sites.size)),
					);
				}
				const score =
					item.base -
					(chosen.length === 0 && list[item.index].internal ? 30 : 0) +
					10 * (1 - overlap) -
					repeats * 14 -
					overlap * 12;
				return { item, score };
			})
			.sort((a, b) => b.score - a.score || a.item.index - b.item.index);
		const { item, score } = scored[0];
		if (score < 25 && chosen.length >= 5) break;
		chosen.push(item);
		pool.splice(pool.indexOf(item), 1);
		output.push({
			index: item.index,
			title: list[item.index].title,
			capability: item.group,
			why: item.why,
		});
	}
	return output;
}
