import type { useReactFlow, Viewport } from "@xyflow/react";
import { createRoot } from "react-dom/client";
import { create } from "zustand";
import { status } from "../coverage";
import { packageColors } from "../features/map/package-colors";
import { searchIndex, type Target } from "../features/search/search-index";
import { ancestors, tree, visible } from "../graph/tree";
import { loadRepository } from "../repository";
import { Scan } from "../Scan";

const root = document.getElementById("root");
if (!root) throw Error("Missing application root");
export const app = createRoot(root);
document.documentElement.style.colorScheme =
	localStorage.getItem("theme") === "light" ? "light" : "dark";
app.render(<Scan />);
export const repo = await loadRepository((progress) =>
	app.render(<Scan progress={progress} />),
).catch((error) => {
	app.render(
		<Scan error={error.message || "Check the local server and retry."} />,
	);
	throw error;
});
export const { files, sites, demo: sample } = repo;
document.title = `${repo.name} · Codebase Explorer`;
export const rows = tree(files);
export const rootCounts = new Map<string, number>();
for (const site of sites) {
	const root = site.from.split("/")[0];
	rootCounts.set(root, (rootCounts.get(root) ?? 0) + 1);
}
export const maxImports = Array.from(rootCounts.values()).reduce(
	(a, b) => Math.max(a, b),
	1,
);
export const roots = rows.filter((r) => !r.depth);
export const colors = packageColors(roots);
export const presets = [
	sample ? "Packages" : "Top level",
	"Folders",
	"All files",
];
export const expanded = (level: number) =>
	new Set(
		rows
			.filter((r) => r.count && (level === 2 || r.depth < level))
			.map((r) => r.path),
	);
const initialOpen = sample
	? new Set([...expanded(1), "checkout/services", "inventory/storage"])
	: expanded(0);
export const useView = create(() => ({
	open: initialOpen,
	basis: initialOpen,
	focus: null as Viewport | null,
	source: null as Target | null,
	sel: "",
	panel: true,
	highlight: "",
}));

export const find = searchIndex(rows, repo);
type View = ReturnType<typeof useView.getState>;
type Entry = { view: View; camera: Viewport };
export let camera: ReturnType<typeof useReactFlow>;
export const useHistory = create(() => ({
	back: [] as Entry[],
	forward: [] as Entry[],
}));
function capture() {
	return { view: useView.getState(), camera: camera.getViewport() };
}
export function set(change: Partial<View> | ((view: View) => Partial<View>)) {
	const current = capture();
	const patch = typeof change === "function" ? change(current.view) : change;
	if ("sel" in patch) {
		patch.focus = null;
		if (current.view.focus && !patch.sel)
			camera.setViewport(current.view.focus);
	}
	if ("sel" in patch && !("source" in patch)) patch.source = null;
	if (
		!(Object.keys(patch) as (keyof View)[]).some(
			(k) => patch[k] !== current.view[k],
		)
	)
		return;
	if ("sel" in patch || "source" in patch || "focus" in patch)
		useHistory.setState((h) => ({
			back: [...h.back.slice(-79), current],
			forward: [],
		}));
	useView.setState(patch);
}
export function travel(dir: "back" | "forward") {
	const h = useHistory.getState(),
		other = dir === "back" ? "forward" : "back";
	const entry = h[dir].at(-1);
	if (!entry) return;
	useHistory.setState({
		[dir]: h[dir].slice(0, -1),
		[other]: [...h[other], capture()],
	});
	useView.setState(entry.view);
	camera.setViewport(entry.camera);
}
export function openSource(path: string, line = 1, column?: number) {
	const statement = repo.analysis[path].imports.find(
		(i) => i.line === line && (column === undefined || i.column === column),
	);
	const endLine = statement
		? Math.max(line, statement.endLine - Number(statement.endColumn === 1))
		: line;
	set({ source: { path, line, endLine } });
}
export function closeSource() {
	const current = useView.getState();
	const previous = useHistory.getState().back.at(-1)?.view;
	if (
		previous &&
		previous.sel === current.sel &&
		previous.open === current.open &&
		!previous.source
	) {
		travel("back");
		return;
	}
	useView.setState({ source: null });
}

let pendingReveal: string | undefined;
export function reveal(file: string, line = 0) {
	const open = new Set([...useView.getState().open, ...ancestors(file)]);
	pendingReveal = file;
	set({
		open,
		sel: file,
		highlight: "",
		panel: true,
		source: line ? { path: file, line, endLine: line } : null,
	});
}

export const matches = new Map<string, Set<string>>();
for (const file of files) {
	const key = status(repo, file);
	const paths = matches.get(key) ?? new Set();
	for (const path of [...ancestors(file), file]) paths.add(path);
	matches.set(key, paths);
}
export function change(open: Set<string>, repack = false) {
	set((s) => ({
		open,
		basis: repack ? open : s.basis,
		sel: visible(s.sel, open),
	}));
}
export function toggle(p: string) {
	const next = new Set(useView.getState().open);
	if (next.has(p)) next.delete(p);
	else next.add(p);
	change(next);
}
export function select(p: string) {
	if (useView.getState().focus) {
		reveal(p);
		return;
	}
	set((s) => ({ sel: s.sel === p ? "" : p, panel: true, highlight: "" }));
}
export const fitOptions = { padding: 0.23, maxZoom: 1.25 };
export function bindCamera(flow: typeof camera) {
	camera = flow;
}
export function takeReveal() {
	const path = pendingReveal;
	pendingReveal = undefined;
	return path;
}
