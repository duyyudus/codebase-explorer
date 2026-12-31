import { expect, test } from "vitest";
import { schedule } from "./schedule";

test("background jobs pause between steps, prioritize within scope and unblock on abort", async () => {
	const ctrl = new AbortController(),
		q = schedule(ctrl.signal);
	const plans = ["api/main.ts", "src/app.ts"].map((path) => ({
		selection: { path },
		label: path,
		files: [path],
		children: [],
	}));
	q.control("focus", "src");
	expect(q.choose(plans)).toBe(plans[1]);
	q.control("focus", "other");
	expect(q.choose(plans)).toBe(plans[0]);
	q.control("pause");
	let done = false;
	const pending = q.wait().then(() => {
		done = true;
	});
	await Promise.resolve();
	expect(done).toBe(false);
	q.control("resume");
	await pending;
	expect(done).toBe(true);
	q.control("pause");
	const next = q.wait();
	ctrl.abort();
	await expect(next).rejects.toThrow();
});
