import type { Plan } from "./hierarchy";
export function schedule(signal: AbortSignal) {
	let focus = "",
		paused = false,
		wake: (() => void) | undefined;
	function resume() {
		paused = false;
		wake?.();
		wake = undefined;
	}
	signal.addEventListener("abort", resume, { once: true });
	return {
		control(action: string, path?: string) {
			if (action === "pause") paused = true;
			if (action === "resume") resume();
			if (action === "focus" && typeof path === "string") focus = path;
		},
		async wait() {
			while (paused && !signal.aborted)
				await new Promise<void>((resolve) => {
					wake = resolve;
				});
			signal.throwIfAborted();
		},
		choose(pending: Plan[]) {
			const matches = (n: Plan): boolean =>
				n.files.some((f) => f === focus || f.startsWith(`${focus}/`)) ||
				n.children.some(matches);
			return (focus && pending.find(matches)) || pending[0];
		},
	};
}
export type Schedule = ReturnType<typeof schedule>;
