import type { Link, Origin } from "../../flow";
import type { Snapshot } from "../../index-model";
import { sourceAt } from "../indexing/source";
import type { SemanticGraph } from "../semantics";
import { forView } from "../semantics/views";
import { steps } from "./steps";
export function linkIndex(graph: SemanticGraph, repo: Snapshot) {
	const units = new Map(graph.units.map((u) => [u.path, u]));
	const files = new Map<string, Map<string, Link>>();
	const symbols = new Map<string, Map<string, number>>();
	for (const edge of graph.edges) {
		const call = units.get(edge.path)?.calls[edge.call];
		if (!call || edge.confidence === "Unresolved") continue;
		const row = files.get(edge.path) ?? new Map<string, Link>();
		files.set(edge.path, row);
		const link: Link = { confidence: edge.confidence, reason: edge.reason };
		const target = edge.target;
		if (target) {
			const d = units.get(target.path)?.symbols[target.index];
			if (d) {
				let table = symbols.get(target.path);
				if (!table) {
					table = new Map();
					repo.analysis[target.path].definitions.forEach((a, i) => {
						if (a.kind === "function" || a.kind === "method")
							table?.set(
								`${a.line}:${a.column}:${a.name.split("::").at(-1)}`,
								i,
							);
					});
					symbols.set(target.path, table);
				}
				link.target = {
					path: target.path,
					line: d.line,
					name: d.name,
					symbol: table.get(`${d.line}:${d.column}:${d.name}`),
				};
			}
		}
		row.set(`${call.line}:${call.column}`, link);
	}
	return files;
}
export function flows(root: string, current: () => Snapshot | undefined) {
	let cache = new WeakMap<Snapshot, Promise<ReturnType<typeof linkIndex>>>();
	return async (origin: Origin, hash: string) => {
		const repo = current(),
			{ path, symbol } = origin;
		if (
			!repo ||
			typeof path !== "string" ||
			!Object.hasOwn(repo.analysis, path) ||
			!Number.isInteger(symbol) ||
			!repo.analysis[path].definitions[symbol]
		)
			throw Error();
		const { source } = await sourceAt(root, repo, path, hash);
		if (source === undefined) throw Error();
		let links = cache.get(repo);
		if (!links) {
			cache = new WeakMap();
			links = forView(root, repo)
				.then((g) => linkIndex(g, repo))
				.catch((e) => {
					cache.delete(repo);
					throw e;
				});
			cache.set(repo, links);
		}
		const data = await steps(
			origin,
			repo.analysis[path],
			source,
			(await links).get(path) ?? new Map(),
		);
		if (repo !== current()) throw Error();
		return data;
	};
}
