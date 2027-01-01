import type { Snapshot } from "../../index-model";
import { type SemanticGraph, semantics } from "./index";

// Concurrent views of the same indexed snapshot share one linking pass.
// Retain only a weak reference once the compact view projections are built.
const pending = new WeakMap<Snapshot, Promise<SemanticGraph>>();
const ready = new WeakMap<Snapshot, WeakRef<SemanticGraph>>();
export function forView(root: string, repo: Snapshot) {
	const graph = ready.get(repo)?.deref();
	if (graph) return Promise.resolve(graph);
	const active = pending.get(repo);
	if (active) return active;
	const work = semantics(root, repo)
		.then((g) => {
			ready.set(repo, new WeakRef(g));
			return g;
		})
		.finally(() => pending.delete(repo));
	pending.set(repo, work);
	return work;
}
