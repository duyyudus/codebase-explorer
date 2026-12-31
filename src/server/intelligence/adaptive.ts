import type { Snapshot } from "../../index-model";
import {
	budgets,
	type Depth,
	type Selection,
	type Understanding,
} from "../../intelligence";
import { semantics } from "../semantics";
import { architecture, overviewText } from "./architecture";
import { ModelError } from "./client";
import { filesFor } from "./context";
import type { Plan } from "./hierarchy";
import { addLoops } from "./loops";
import { traces } from "./paths";

function merge(label: string, children: Plan[], path: string): Plan {
	return {
		rollup: true,
		label,
		children,
		selection: { path },
		files: children.map((c) => c.files[0]).slice(0, 3),
	};
}
export function adaptiveMode(mode: Selection["mode"]): mode is Depth {
	return typeof mode === "string" && Object.hasOwn(budgets, mode);
}
export async function adaptive(
	root: string,
	repo: Snapshot,
	selection: Selection,
	directory?: string,
) {
	const { mode, path } = selection;
	if (
		!adaptiveMode(mode) ||
		selection.symbol !== undefined ||
		Object.hasOwn(repo.analysis, path)
	)
		throw new ModelError("Choose a repository or folder.");
	const files = filesFor(repo, selection);
	const graph = await semantics(root, repo, directory);
	const groups = architecture(
		repo,
		graph,
		files,
		await overviewText(root, repo, path),
		path,
	);
	const trace = traces(graph, new Set(files));
	const coverage: Understanding = {
		packages: [],
		eligible: groups.length,
		files: 0,
		indexed: files.length,
		paths: 0,
		hops: 0,
		functions: 0,
		anchors: 0,
	};
	// Four requests per anchor covers file, trace, package and amortized synthesis.
	const cap = budgets[mode] / 4;
	const count = Math.min(groups.length, Math.ceil(cap * 0.75));
	const selected = groups.slice(0, count).map((g) => ({ ...g, take: 1 }));
	let remaining = cap - count;
	while (remaining > 0) {
		const next = selected
			.filter((g) => g.take < Math.min(4, g.files.length))
			.sort((a, b) => b.weight / b.take - a.weight / a.take)[0];
		if (!next) {
			const g = groups[selected.length];
			if (!g) break;
			selected.push({ ...g, take: 1 });
		} else next.take++;
		remaining--;
	}
	const functions = new Set<string>();
	let layer: Plan[] = selected.map((group) => {
		const name =
			[path, group.name === "." ? "" : group.name].filter(Boolean).join("/") ||
			".";
		coverage.packages.push(name);
		const children = group.files.slice(0, group.take).map((file) => {
			coverage.anchors++;
			const steps = trace(file);
			const node: Plan = {
				anchor: true,
				label: file,
				files: [file],
				selection: { path: file },
				children: [],
			};
			if (steps.length) {
				coverage.paths++;
				coverage.hops += steps.length - 1;
				for (const s of steps) functions.add(`${s.path}:${s.definition}`);
				node.children.push({
					label: `Static calls · ${steps.map((s) => s.name).join(" → ")}`,
					selection: { path: file },
					files: [...new Set(steps.map((s) => s.path))],
					steps,
					children: [],
				});
			} else {
				const pick = repo.analysis[file].definitions
					.map((d, i) => ({ d, i }))
					.filter(
						({ d }) =>
							["function", "method"].includes(d.kind) && d.endLine > d.line,
					)
					.sort(
						(a, b) =>
							Number(b.d.name === "main") - Number(a.d.name === "main") ||
							b.d.endLine - b.d.line - (a.d.endLine - a.d.line),
					)[0];
				if (pick) {
					functions.add(`${file}:${pick.d.line}`);
					node.children.push({
						label: `Function · ${pick.d.name}`,
						selection: { path: file, symbol: pick.i },
						files: [file],
						children: [],
					});
				}
			}
			return node;
		});
		return {
			...merge(`Package · ${name}`, children, path),
			rollup: false,
			files: group.files.slice(0, 3),
		};
	});
	coverage.functions = functions.size;
	while (layer.length > 4) {
		const next: Plan[] = [];
		for (let i = 0; i < layer.length; i += 4) {
			const batch = layer.slice(i, i + 4);
			next.push(
				batch.length === 1
					? batch[0]
					: merge(`Synthesis · ${batch[0].files[0]} …`, batch, path),
			);
		}
		layer = next;
	}
	const tree = merge(
		path ? `Folder · ${path}` : `Repository · ${repo.name}`,
		layer,
		path,
	);
	await addLoops(root, repo, graph, tree);
	return { tree, coverage };
}
