import { EventEmitter } from "node:events";
import { type FSWatcher, watch } from "node:fs";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { watchProject } from "./watch";

vi.mock("node:fs", async (original) => ({
	...(await original<typeof import("node:fs")>()),
	watch: vi.fn(),
}));

test("watch batches are isolated from later writes and invalidated on uncertainty", () => {
	const handle = Object.assign(new EventEmitter(), { close: vi.fn() });
	vi.mocked(watch).mockReturnValue(handle as unknown as FSWatcher);
	const watcher = watchProject("project", {});
	try {
		watcher.current();
		const emit = vi.mocked(watch).mock.calls[0].at(-1) as unknown as (
			event: string,
			path: string | null,
		) => void;
		expect(watcher.take()).toBeUndefined();
		emit("change", join("src", "a.py"));
		emit("change", join("src", "a.py"));
		const active = watcher.take();
		emit("change", "b.py");
		expect(active).toEqual(new Set(["src/a.py"]));
		expect(watcher.take()).toEqual(new Set(["b.py"]));
		for (const [event, path] of [
			["rename", "a.py"],
			["change", null],
			["change", ".gitignore"],
			["change", "build/compile_commands.json"],
			["change", "../bad"],
		] as const) {
			emit(event, path);
			emit("change", "a.py");
			expect(watcher.take()).toBeUndefined();
		}
		for (let i = 0; i < 65; i++) emit("change", String(i));
		expect(watcher.take()).toBeUndefined();
		emit("change", "file.py");
		handle.emit("error", Error("lost events"));
		watcher.current();
		expect(watcher.take()).toBeUndefined();
	} finally {
		watcher.close();
	}
});

test("streams share the watcher, coalesce saves and release it after the last disconnect", () => {
	vi.useFakeTimers();
	const handle = Object.assign(new EventEmitter(), { close: vi.fn() });
	vi.mocked(watch)
		.mockClear()
		.mockReturnValue(handle as unknown as FSWatcher);
	const watcher = watchProject("project", {});
	try {
		const a = vi.fn(),
			b = vi.fn();
		const leave = watcher.subscribe(a);
		const emit = vi.mocked(watch).mock.calls[0].at(-1) as unknown as (
			event: string,
			path: string,
		) => void;
		expect(a).toHaveBeenCalledWith(1);
		vi.advanceTimersByTime(61000);
		expect(handle.close).not.toHaveBeenCalled();
		const stop = watcher.subscribe(b);
		expect(watch).toHaveBeenCalledTimes(1);
		emit("change", "x.py");
		emit("change", "y.py");
		vi.advanceTimersByTime(300);
		expect(a.mock.calls).toEqual([[1], [2]]);
		expect(b.mock.calls).toEqual([[1], [2]]);
		leave();
		emit("change", "x.py");
		vi.advanceTimersByTime(61000);
		expect(a).toHaveBeenCalledTimes(2);
		expect(b).toHaveBeenLastCalledWith(3);
		expect(handle.close).not.toHaveBeenCalled();
		stop();
		vi.advanceTimersByTime(60000);
		expect(handle.close).toHaveBeenCalledTimes(1);
	} finally {
		watcher.close();
		vi.useRealTimers();
	}
});
