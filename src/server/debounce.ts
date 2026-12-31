// One quiet period per notification batch. Windows can report multiple events
// for a single write, so count distinct paths rather than raw notifications.
export function editDebounce(notify: () => void) {
	let timer: NodeJS.Timeout | undefined;
	let first = 0;
	let last = 0;
	let quiet = 0;
	function cancel() {
		clearTimeout(timer);
		timer = undefined;
	}
	function schedule(paths: number | undefined) {
		const now = performance.now();
		if (!timer) {
			first = last = now;
			quiet = 65;
		}
		const elapsed = now - first;
		if (paths === undefined || paths > 16) {
			// Structural events and bulk operations retain the conservative delay.
			quiet = 300;
		} else if (paths > 1 || elapsed >= 20) {
			// Leave room for the next write at the observed cadence. Never shorten
			// a burst's quiet period because of a duplicate event.
			quiet = Math.min(300, Math.max(quiet, 120, 2 * (now - last)));
		}
		last = now;
		clearTimeout(timer);
		timer = setTimeout(
			() => {
				timer = undefined;
				notify();
			},
			Math.ceil(Math.min(quiet, Math.max(0, 2000 - elapsed))),
		);
		timer.unref();
	}
	return { schedule, cancel };
}
