import { loadRepository } from "../api/repository";
import type { ScanProgress, Snapshot } from "../index-model";
import { useHistory } from "./history";
import { derive, repository } from "./repository";
import { useView, type View } from "./view";

export function install(snapshot: Snapshot) {
	const next = derive(snapshot);
	const previous = repository.getState().current;
	if (!previous) {
		useView.setState({ open: next.initialOpen, basis: next.initialOpen });
	} else {
		const folders = new Set(
			next.rows.filter((r) => r.count).map((r) => r.path),
		);
		const paths = new Set(next.rows.map((r) => r.path));
		// Source navigation compares expansion sets by identity across history entries.
		const pruned = new Map<Set<string>, Set<string>>();
		function prune(set: Set<string>) {
			const cached = pruned.get(set);
			if (cached) return cached;
			const kept = new Set([...set].filter((p) => folders.has(p)));
			const result = kept.size === set.size ? set : kept;
			pruned.set(set, result);
			return result;
		}
		function reconcile(view: View) {
			const open = prune(view.open);
			const sel = paths.has(view.sel) ? view.sel : "";
			return {
				...view,
				fold: null,
				sel,
				open,
				basis: prune(view.basis),
				focus: sel ? view.focus : null,
				source:
					view.source && Object.hasOwn(snapshot.analysis, view.source.path)
						? view.source
						: null,
			};
		}
		useView.setState(reconcile);
		const history = useHistory.getState();
		const update = (entries: typeof history.back) =>
			entries
				.filter(({ view }) => !view.sel || paths.has(view.sel))
				.map((entry) => ({ ...entry, view: reconcile(entry.view) }));
		useHistory.setState({
			back: update(history.back),
			forward: update(history.forward),
		});
	}
	repository.setState({ current: next });
}
export async function scan(
	refresh: boolean,
	progress: (p: ScanProgress) => void,
) {
	const snapshot = await loadRepository(progress, refresh);
	install(snapshot);
	document.title = `${snapshot.name} · Codebase Explorer`;
}
