import type { Snapshot } from "../../index-model";
import type { Context, Explanation, Selection } from "../../intelligence";
import { components } from "../semantics/components";
import { ModelError } from "./client";
import { context, filesFor } from "./context";
import { traceContext } from "./paths";
export type Plan = {
	steps?: Parameters<typeof traceContext>[2];
	label: string;
	selection: Selection;
	files: string[];
	children: Plan[];
};

export function plan(repo: Snapshot, selection: Selection): Plan {
	const { path, mode, symbol } = selection;
	const files = filesFor(repo, selection);
	const isFile = Object.hasOwn(repo.analysis, path);
	function leaf(target: Selection, paths: string[]): Plan {
		const name =
			target.symbol === undefined
				? undefined
				: repo.analysis[target.path].definitions[target.symbol].name;
		return {
			label: name
				? `Function · ${target.path} · ${name}`
				: target.path || repo.name,
			selection: target,
			files: paths,
			children: [],
		};
	}
	function filePlan(file: string) {
		const node = leaf({ path: file }, [file]);
		const defs = repo.analysis[file].definitions;
		const suitable = defs
			.map((d, i) => ({ d, i }))
			.filter(
				({ d }) =>
					["function", "method"].includes(d.kind) && d.endLine > d.line,
			);
		const pick = suitable.find(({ d }) => d.name === "main") ?? suitable[0];
		if (pick) node.children.push(leaf({ path: file, symbol: pick.i }, [file]));
		return node;
	}
	if (symbol !== undefined || !mode || mode === "direct")
		return leaf(selection, files);
	if (mode === "hierarchy" && isFile) return filePlan(path);
	if (mode !== "component" && mode !== "hierarchy")
		throw new ModelError("Invalid summary mode.");
	const groups = components(repo.sites, []);
	function component(anchor: string, paths: string[]): Plan {
		return {
			label: `Component · ${anchor}`,
			selection: { path: anchor },
			files: paths,
			children: [filePlan(anchor)],
		};
	}
	function related(file: string) {
		const cluster = groups.find((g) => g.files.includes(file));
		if (cluster) return cluster.files;
		return [
			...new Set(
				repo.sites
					.filter((s) => s.from === file || s.to === file)
					.map((s) => (s.from === file ? s.to : s.from)),
			),
		];
	}
	if (mode === "component") {
		const group = related(path);
		if (!isFile || !group.length)
			throw new ModelError(
				"No dependency group found for this file. Try the file summary.",
			);
		return component(path, [
			path,
			...group.filter((f) => f !== path && repo.analysis[f]?.sourceHash),
		]);
	}
	const root = leaf(selection, files);
	root.label = path ? `Folder · ${path}` : `Repository · ${repo.name}`;
	const allowed = new Set(files);
	const used = new Set<string>();
	const candidates = files.filter(
		(p) => !/(^|\/)(vendor|tests?|third.party|node_modules)\//i.test(p),
	);
	for (const file of candidates.length ? candidates : files) {
		if (used.has(file)) continue;
		const group = related(file);
		const paths = [file, ...group.filter((f) => f !== file && allowed.has(f))];
		for (const p of paths) used.add(p);
		root.children.push(
			paths.length > 1 ? component(file, paths) : filePlan(file),
		);
		if (root.children.length === 2) break;
	}
	root.files = root.children.flatMap((n) => n.files.slice(0, 1));
	return root;
}
export async function summarize(
	root: string,
	repo: Snapshot,
	node: Plan,
	generate: (data: Context, node: Plan) => Promise<Explanation>,
): Promise<Explanation> {
	const children: Explanation[] = [];
	for (const child of node.children)
		children.push(await summarize(root, repo, child, generate));
	const data = node.steps
		? await traceContext(root, repo, node.steps)
		: await context(
				root,
				repo,
				node.selection,
				children.length ? 5200 : 9000,
				node.files,
			);
	if (children.length) {
		data.subject = node.label;
		data.sampled = true;
		data.priorInterpretations = children.map((s) => s.summary.slice(0, 400));
		for (const child of children)
			for (const citation of child.citations.slice(
				0,
				children.length > 2 ? 1 : 2,
			)) {
				if (
					!data.evidence.some(
						(e) => e.path === citation.path && e.line === citation.line,
					)
				)
					data.evidence.push(citation);
			}
		while (
			Buffer.byteLength(JSON.stringify(data)) > 10600 &&
			data.priorInterpretations.some((x) => x.length > 100)
		) {
			data.priorInterpretations = data.priorInterpretations.map((x) =>
				x.slice(0, Math.floor(x.length * 0.8)),
			);
		}
	}
	return { ...(await generate(data, node)), subject: node.label, children };
}
