import type { useReactFlow, Viewport } from "@xyflow/react";
import { create } from "zustand";
import { useView, type View } from "./view";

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
export function bindCamera(flow: typeof camera) {
	camera = flow;
}
