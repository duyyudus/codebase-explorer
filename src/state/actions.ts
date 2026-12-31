import { captureFold } from "../features/map/fold";
import type { Card } from "../features/map/layout";
import { ancestors, visible } from "../graph/tree";
import { set, travel, useHistory } from "./history";
import { repository } from "./repository";
import { useView } from "./view";
export function openSource(path: string, line = 1, column?: number) {
	const repo = repository.getState().current?.repo;
	if (!repo?.analysis[path]) return;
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
		fold: null,
		sel: file,
		highlight: "",
		panel: true,
		source: line ? { path: file, line, endLine: line } : null,
	});
}

export function change(open: Set<string>, repack = false) {
	set((s) => ({
		open,
		fold: null,
		basis: repack ? open : s.basis,
		sel: visible(s.sel, open),
	}));
}
export function toggle(p: string, cards: Card[]) {
	const next = new Set(useView.getState().open);
	if (next.has(p)) next.delete(p);
	else next.add(p);
	const { focus, sel, fold: previous } = useView.getState();
	const fold = captureFold(cards, p, focus ? sel : "", previous);
	if (focus) set({ open: next, fold });
	else set({ open: next, fold, sel: visible(sel, next) });
}
export function select(p: string) {
	if (useView.getState().focus) {
		reveal(p);
		return;
	}
	set((s) => ({ sel: s.sel === p ? "" : p, panel: true, highlight: "" }));
}
export function takeReveal() {
	const path = pendingReveal;
	pendingReveal = undefined;
	return path;
}
