import type { Guide, Location } from "../guide";
import type { Snapshot } from "../index-model";
import { componentMap } from "./component-map";
import { shortlist } from "./discovery/curate";
import { boundaries } from "./discovery/http";
import { annotateInterfaces } from "./discovery/interfaces";
import { mountRoutes } from "./discovery/mounts";
import { pythonEntries } from "./discovery/python-entries";
import { rank } from "./discovery/ranking";
import { describeResources } from "./discovery/resources";
import { responsibilities } from "./discovery/roles";
import { declared, sources } from "./discovery/roots";
import { markDocumented } from "./discovery/signals";
import { workflows } from "./discovery/workflows";
import { digest } from "./indexing/source";
import { overviewPath, overviewText } from "./intelligence/architecture";
import { filesFor } from "./intelligence/context";
import type { SemanticGraph } from "./semantics";
import { forView } from "./semantics/views";

export function description(text: string, path = "README.md") {
	const lines = text.split(/\r?\n/);
	const start = lines.findIndex((l) =>
		/^#+\s+(overview|description|introduction|about)\s*$/i.test(l),
	);
	let code = false;
	const rst = path.toLowerCase().endsWith(".rst");
	for (let i = start + 1; i < lines.length; i++) {
		const s = lines[i].trim();
		if (/^(```|~~~)/.test(s)) code = !code;
		if (code || s.length < 12 || /^[#!<>|[\-*]/.test(s)) continue;
		// Skip reStructuredText directives, fields, indented blocks and titles.
		if (
			rst &&
			(/^(?:\s|\.\.|:|`[^`]+`_*$|([=~^"'+._])\1+$)/.test(lines[i]) ||
				/^([=~\-^"'+*#._])\1{2,}\s*$/.test(lines[i + 1] ?? ""))
		)
			continue;
		return {
			text: s
				.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
				.replace(/`([^`<]+?)\s*<[^>]+>`_+/g, "$1")
				.replaceAll("`", "")
				.slice(0, 460),
			line: i + 1,
			path,
		};
	}
}
export function orient(
	repo: Snapshot,
	g: SemanticGraph,
	roots: Location[] = [],
	roles: Record<string, string> = {},
): Guide {
	const targets = new Map(
		g.build.targets.flatMap((t) => (t.entry ? [[t.entry, t] as const] : [])),
	);
	const files = Object.values(repo.analysis).some((a) => a.sourceHash)
		? filesFor(repo, { path: "" })
		: [];
	const units = new Map(g.units.map((u) => [u.path, u]));
	const entries: Location[] = [...roots];
	for (const path of files) {
		const u = units.get(path),
			target = targets.get(path);
		if (!u) continue;
		const line = u.entries[0];
		if (line || target)
			entries.push({
				path,
				line: line ?? 1,
				label: target ? `${target.name} · ${target.kind}` : "Entry point",
			});
	}
	const reading: Location[] = [];
	const add = (p: string, line: number, label: string) => {
		if (repo.analysis[p]?.sourceHash && !reading.some((s) => s.path === p))
			reading.push({ path: p, line, label });
	};
	const first =
		entries.find((e) => !/(^|\/)(tests?|vendor|third.party)\//.test(e.path)) ??
		entries[0];
	if (first) {
		add(first.path, first.line, `Start at ${first.label}`);
		const api = new Set(g.api.map((a) => a.path));
		const dep = repo.sites.find((s) => s.from === first.path && api.has(s.to));
		const unit = units.get(first.path);
		const edges = g.edges.filter(
			(e) => e.path === first.path && e.target && e.target.path !== first.path,
		);
		const counts = new Map<string, number>();
		for (const e of edges) {
			const name = unit?.calls[e.call].name;
			if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
		}
		const score = (edge: (typeof edges)[number]) => {
			const call = unit?.calls[edge.call];
			return (
				(edge.confidence === "Resolved" ? 100 : 0) +
				(call?.caller != null && unit?.symbols[call.caller].line === first.line
					? 20
					: 0) +
				(counts.get(call?.name ?? "") ?? 0)
			);
		};
		const edge = edges.sort((a, b) => score(b) - score(a))[0];
		if (dep) {
			const symbols = units.get(dep.to)?.symbols;
			const match =
				edge && symbols?.find((s) => s.name === unit?.calls[edge.call].name);
			add(
				dep.to,
				match?.line ?? symbols?.[0]?.line ?? 1,
				match ? `Inspect ${match.name}` : "Inspect the imported interface",
			);
		}
		if (edge?.target) {
			const fn = units.get(edge.target.path)?.symbols[edge.target.index];
			if (fn)
				add(edge.target.path, fn.line, `${edge.confidence} call · ${fn.name}`);
		}
	}
	if (!reading.length)
		for (const api of g.api) {
			const symbol = units.get(api.path)?.symbols[api.index];
			if (symbol)
				add(api.path, symbol.line, "Public interface · " + symbol.name);
			if (reading.length >= 4) break;
		}
	return { entries, reading, roles, ...componentMap(repo, g, roles) };
}
export async function buildGuide(root: string, repo: Snapshot) {
	const graph = await forView(root, repo);
	const path = overviewPath(repo);
	const texts = await sources(root, repo),
		roots = declared(repo, texts);
	mountRoutes(texts, roots);
	const readme = await overviewText(root, repo, "");
	roots.push(...pythonEntries(graph, texts, readme, roots));
	const guide: Guide = {
		...orient(repo, graph, roots, responsibilities(texts, roots)),
		boundaries: boundaries(texts, roots),
		purpose: description(readme, path),
	};
	guide.workflows = workflows(graph, guide);
	markDocumented(guide, readme);
	annotateInterfaces(graph, guide.workflows);
	describeResources(guide.workflows, readme);
	guide.recommendations = rank(guide);
	const { prompt, ids } = shortlist(guide);
	guide.catalogKey = digest(JSON.stringify([prompt, ...ids.values()]));
	if (roots.length)
		guide.reading = guide.recommendations
			.slice(0, 4)
			.map((p) => guide.workflows?.[p.index])
			.filter((w): w is NonNullable<typeof w> => !!w)
			.map((w) => ({
				...w.entry,
				label:
					w.title.toLowerCase() === w.reason.toLowerCase()
						? w.title
						: w.title + " · " + w.reason,
			}));
	return guide;
}
export function guideLoader(root: string, current: () => Snapshot | undefined) {
	let last: Snapshot | undefined, pending: Promise<Guide> | undefined;
	return async () => {
		const repo = current();
		if (!repo) throw Error();
		if (last !== repo || !pending) {
			last = repo;
			pending = buildGuide(root, repo).catch((e) => {
				if (last === repo) pending = undefined;
				throw e;
			});
		}
		const data = await pending;
		if (repo !== current()) throw Error();
		return data;
	};
}
