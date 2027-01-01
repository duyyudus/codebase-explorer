import { type Component, componentName, type Interaction } from "../guide";
import type { Snapshot } from "../index-model";
import type { SemanticGraph } from "./semantics";

type Example = Interaction["examples"][number];
export function componentMap(
	repo: Snapshot,
	graph: SemanticGraph,
	roles: Record<string, string> = {},
) {
	const groups = new Map<string, Component>();
	const units = new Map(graph.units.map((u) => [u.path, u]));
	const names = new Map<string, string>();
	for (const unit of graph.units) {
		const name = roles[unit.path] ?? componentName(unit.path);
		names.set(unit.path, name);
		const group = groups.get(name) ?? {
			name,
			files: 0,
			api: [],
			interfaces: 0,
			example: { path: unit.path, line: 1, label: "Browse source" },
		};
		group.files++;
		if (unit.entries[0] && group.example.line === 1)
			group.example = {
				path: unit.path,
				line: unit.entries[0],
				label: "Entry point",
			};
		groups.set(name, group);
	}
	const arcs = new Map<
		string,
		{ link: Interaction; examples: Map<string, Example> }
	>();
	const uses = new Map<string, number>();
	function connect(fromPath: string, toPath: string) {
		const from = names.get(fromPath),
			to = names.get(toPath);
		if (!from || !to || from === to) return;
		const key = `${from}\0${to}`;
		const arc = arcs.get(key) ?? {
			link: {
				from,
				to,
				resolved: 0,
				probable: 0,
				imports: 0,
				inferred: 0,
				examples: [],
			},
			examples: new Map<string, Example>(),
		};
		arcs.set(key, arc);
		return arc;
	}
	for (const e of graph.edges) {
		if (
			!e.target ||
			(e.confidence !== "Resolved" && e.confidence !== "Probable")
		)
			continue;
		const arc = connect(e.path, e.target.path);
		if (!arc) continue;
		const call = units.get(e.path)?.calls[e.call],
			fn = units.get(e.target.path)?.symbols[e.target.index];
		if (!call || !fn) continue;
		if (e.confidence === "Resolved") arc.link.resolved++;
		else arc.link.probable++;
		const id = `${e.target.path}:${e.target.index}`;
		uses.set(id, (uses.get(id) ?? 0) + 1);
		const key = e.confidence + id;
		const example = arc.examples.get(key) ?? {
			kind: e.confidence,
			source: {
				path: e.path,
				line: call.line,
				label:
					call.caller === null
						? "Module scope"
						: (units.get(e.path)?.symbols[call.caller]?.name ?? call.name),
			},
			destination: { path: e.target.path, line: fn.line, label: fn.name },
			count: 0,
		};
		example.count++;
		arc.examples.set(key, example);
	}
	for (const site of repo.sites) {
		const arc = connect(site.from, site.to);
		if (!arc) continue;
		const kind = site.inferred ? "Inferred" : "Import";
		if (site.inferred) arc.link.inferred++;
		else arc.link.imports++;
		const key = kind + site.to;
		const example = arc.examples.get(key) ?? {
			kind,
			source: { path: site.from, line: site.line, label: "Dependency" },
			destination: {
				path: site.to,
				line: 1,
				label: site.to.split("/").pop() ?? site.to,
			},
			count: 0,
		};
		example.count++;
		arc.examples.set(key, example);
	}
	const links = [...arcs.values()].map(({ link, examples }) => {
		const sorted = [...examples.values()].sort((a, b) => b.count - a.count);
		for (const kind of ["Resolved", "Probable", "Import", "Inferred"])
			link.examples.push(...sorted.filter((e) => e.kind === kind).slice(0, 3));
		return link;
	});
	for (const a of graph.api
		.slice()
		.sort(
			(a, b) =>
				(uses.get(`${b.path}:${b.index}`) ?? 0) -
				(uses.get(`${a.path}:${a.index}`) ?? 0),
		)) {
		const group = groups.get(roles[a.path] ?? componentName(a.path)),
			symbol = units.get(a.path)?.symbols[a.index];
		if (!group || !symbol) continue;
		group.interfaces++;
		if (group.api.length < 12)
			group.api.push({
				label: symbol.name,
				path: a.path,
				line: symbol.line,
				reason: a.evidence.join(", "),
			});
	}
	const components = [...groups.values()].sort(
		(a, b) => b.files - a.files || a.name.localeCompare(b.name),
	);
	return { components, links };
}
