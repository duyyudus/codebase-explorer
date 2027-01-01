import { parseAsync, type SgNode } from "@ast-grep/napi";
import type { Snapshot } from "../../index-model";
import type { Context, Evidence } from "../../intelligence";
import { grammar } from "../analyzers/syntax";
import { sourceAt } from "../indexing/source";
import type { SemanticGraph } from "../semantics";
import type { Plan } from "./hierarchy";

type Site = {
	line: number;
	column: number;
	target: string;
	caller: number | null;
	resolved: boolean;
};
const maxLoopLines = 10;
const loops =
	/^(for_statement|for_in_statement|for_range_loop|while_statement|do_statement)$/;

// Score the body as a unit. A probable link helps select source but never adds a graph hop.
export async function loopSample(path: string, source: string, sites: Site[]) {
	const lang = grammar(path);
	if (!lang || sites.length < 2) return;
	const root = (await parseAsync(lang, source)).root();
	const candidates = new Map<
		number,
		{ node: SgNode; lines: Set<number>; targets: Set<string>; calls: Site[] }
	>();
	const byLine = new Map<number, Site[]>();
	for (const site of sites) {
		const row = byLine.get(site.line) ?? [];
		row.push(site);
		byLine.set(site.line, row);
	}
	const kind = lang === "python" ? "call" : "call_expression";
	for (const node of root.findAll({ rule: { kind } })) {
		const fn = node.field("function");
		if (!fn) continue;
		const line = fn.range().start.line + 1;
		const site = byLine
			.get(line)
			?.find((s) => s.column === fn.range().start.column + 1);
		if (!site) continue;
		const loop = node
			.ancestors()
			.find(
				(n) =>
					loops.test(String(n.kind())) ||
					/^(lambda|lambda_expression|function_definition|arrow_function|function_declaration|method_definition|function_expression)$/.test(
						String(n.kind()),
					),
			);
		if (!loop || !loops.test(String(loop.kind()))) continue;
		const header = loop.range().start.line + 1;
		const item = candidates.get(header) ?? {
			node: loop,
			lines: new Set([header]),
			targets: new Set<string>(),
			calls: [] as Site[],
		};
		item.lines.add(line);
		item.targets.add(site.target);
		item.calls.push(site);
		candidates.set(header, item);
	}
	const best = [...candidates.values()]
		.filter((c) => c.targets.size >= 2)
		.sort((a, b) => b.targets.size - a.targets.size)[0];
	if (!best) return;
	for (const jump of best.node.findAll({
		rule: { any: [{ kind: "break_statement" }, { kind: "return_statement" }] },
	})) {
		const guard = jump
			.ancestors()
			.find(
				(n) =>
					String(n.kind()) === "if_statement" || loops.test(String(n.kind())),
			);
		if (
			guard &&
			String(guard.kind()) === "if_statement" &&
			best.lines.has(guard.range().start.line + 1)
		)
			best.lines.add(jump.range().start.line + 1);
	}
	const linesInLoop = source.split(/\r?\n/);
	const header = linesInLoop[best.node.range().start.line];
	for (const stmt of best.node
		.children()
		.find((c) =>
			["compound_statement", "block", "statement_block"].includes(
				String(c.kind()),
			),
		)
		?.findAll({ rule: { kind: "expression_statement" } }) ?? []) {
		const line = stmt.range().start.line + 1;
		const id = linesInLoop[line - 1]
			?.trim()
			.match(/^([\w$]+)\s*(?:[+*-]?=[^=]|\+\+|--)/)?.[1];
		if (id && header?.split(/\W+/).includes(id)) best.lines.add(line);
	}

	const indices = [...best.lines].sort((a, b) => a - b);
	const evidence: Evidence[] = [];
	for (let i = 0; i < Math.min(maxLoopLines, indices.length); i++) {
		const line =
			indices.length <= maxLoopLines
				? indices[i]
				: indices[Math.round((i * (indices.length - 1)) / (maxLoopLines - 1))];
		const text = linesInLoop[line - 1]?.trim().slice(0, 240);
		if (text) evidence.push({ path, line, text, kind: "loop source" });
	}
	return { evidence, calls: best.calls };
}

export async function addLoops(
	root: string,
	repo: Snapshot,
	graph: SemanticGraph,
	tree: Plan,
) {
	const units = new Map(graph.units.map((u) => [u.path, u]));
	const entries = new Set(
		graph.build.targets.flatMap((t) =>
			t.kind === "executable" && t.entry ? [t.entry] : [],
		),
	);
	const eligible = new Set<string>();
	for (const u of graph.units)
		if (
			u.entries.length ||
			entries.has(u.path) ||
			u.symbols.some((s) => s.name === "main")
		)
			eligible.add(u.path);
	const sites = new Map<string, Site[]>();
	for (const e of graph.edges) {
		if (
			!eligible.has(e.path) ||
			!e.target ||
			!["Resolved", "Probable"].includes(e.confidence)
		)
			continue;
		const call = units.get(e.path)?.calls[e.call];
		if (!call) continue;
		const row = sites.get(e.path) ?? [];
		row.push({
			line: call.line,
			column: call.column,
			target: `${e.target.path}:${e.target.index}`,
			caller: call.caller,
			resolved: e.confidence === "Resolved",
		});
		sites.set(e.path, row);
	}
	async function visit(n: Plan) {
		for (const c of n.children) {
			await visit(c);
			if (!n.loop && c.loop) n.loop = c.loop;
		}
		const path = n.selection.path;
		if (!n.anchor || !sites.has(path)) return;
		const unit = units.get(path);
		const calls =
			sites
				.get(path)
				?.filter(
					(c) =>
						c.caller === null ||
						entries.has(path) ||
						unit?.symbols[c.caller]?.name === "main" ||
						unit?.entries.includes(unit.symbols[c.caller]?.line),
				) ?? [];
		if (calls.length < 2) return;
		const { source } = await sourceAt(
			root,
			repo,
			path,
			repo.analysis[path].sourceHash,
		);
		if (!source) return;
		const sample = await loopSample(path, source, calls).catch(() => undefined);
		if (!sample) return;
		n.loop = sample.evidence;
		const trace = n.children[0];
		const first = trace?.steps?.[0],
			next = trace?.steps?.[1];
		if (!first || !next) return;
		const destination = units
			.get(next.path)
			?.symbols.findIndex(
				(s) => s.name === next.name && s.line === next.definition,
			);
		const original = calls.find(
			(c) =>
				c.resolved &&
				c.line === first.line &&
				c.target === `${next.path}:${destination}` &&
				unit?.symbols[c.caller ?? -1]?.line === first.definition,
		);
		const repeat =
			original &&
			sample.calls.find(
				(c) =>
					c.resolved &&
					c.target === original.target &&
					c.caller === original.caller,
			);
		if (repeat) {
			first.line = repeat.line;
			trace.loop = n.loop;
		}
	}
	await visit(tree);
}
export function includeLoop(data: Context, loop: Evidence[]) {
	const extra = loop.map(
		(e) =>
			data.evidence.find(
				(x) =>
					x.path === e.path && x.line === e.line && x.kind === "resolved call",
			) ?? e,
	);
	const rest = data.evidence.filter(
		(e) => !extra.some((x) => x.path === e.path && x.line === e.line),
	);
	const merged = { ...data, evidence: [...extra, ...rest] };
	while (Buffer.byteLength(JSON.stringify(merged)) > 10500) {
		let index = merged.evidence.length - 1;
		while (
			index >= 0 &&
			!["source", "import"].includes(merged.evidence[index].kind)
		)
			index--;
		if (index < 0) return;
		merged.evidence.splice(index, 1);
	}
	data.evidence = merged.evidence;
}
