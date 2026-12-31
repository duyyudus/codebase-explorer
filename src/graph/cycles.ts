import { indexLinks, type Links, trace } from "./architecture";
import type { Site } from "./dependencies";

export const topLevel = (p: string) => p.split("/")[0];

// Iterative Kosaraju traversal avoids call-stack limits on long import chains.
function finishOrder(graph: Links) {
	const seen = new Set<string>(),
		order: string[] = [];
	for (const root of graph.keys()) {
		if (seen.has(root)) continue;
		const stack: [string, boolean][] = [[root, false]];
		while (stack.length) {
			const entry = stack.pop();
			if (!entry) break;
			const [node, finished] = entry;
			if (finished) {
				order.push(node);
				continue;
			}
			if (seen.has(node)) continue;
			seen.add(node);
			stack.push([node, true]);
			for (const child of graph.get(node)?.keys() ?? [])
				if (!seen.has(child)) stack.push([child, false]);
		}
	}
	return order;
}

export function cycles(sites: Site[], packages = false) {
	const edges = packages
		? sites
				.map((s) => ({
					...s,
					from: topLevel(s.from),
					to: topLevel(s.to),
					original: s,
				}))
				.filter((s) => s.from !== s.to)
		: sites;
	const graph = indexLinks(edges);
	const reverse = indexLinks(edges, true);
	const seen = new Set<string>();
	const groups: string[][] = [];
	for (const root of finishOrder(graph).reverse()) {
		if (seen.has(root)) continue;
		const group: string[] = [];
		const stack = [root];
		seen.add(root);
		while (stack.length) {
			const node = stack.pop();
			if (node === undefined) break;
			group.push(node);
			for (const parent of reverse.get(node)?.keys() ?? []) {
				if (!seen.has(parent)) {
					seen.add(parent);
					stack.push(parent);
				}
			}
		}
		if (group.length > 1 || graph.get(root)?.has(root))
			groups.push(group.sort());
	}
	groups.sort((a, b) => b.length - a.length || a[0].localeCompare(b[0]));
	return { groups, loop: (member: string) => trace(graph, member, member) };
}
