import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { editDebounce } from "./debounce";

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

test("an isolated write stays fast even when the OS reports it twice", () => {
	const send = vi.fn();
	const batch = editDebounce(send);
	batch.schedule(1);
	vi.advanceTimersByTime(5);
	batch.schedule(1);
	vi.advanceTimersByTime(64);
	expect(send).not.toHaveBeenCalled();
	vi.advanceTimersByTime(1);
	expect(send).toHaveBeenCalledTimes(1);
});

test("a 12-file burst coalesces, then the next save returns to the short delay", () => {
	const send = vi.fn();
	const batch = editDebounce(send);
	for (let count = 1; count <= 12; count++) {
		if (count > 1) vi.advanceTimersByTime(25);
		batch.schedule(count);
	}
	vi.advanceTimersByTime(119);
	expect(send).not.toHaveBeenCalled();
	vi.advanceTimersByTime(1);
	expect(send).toHaveBeenCalledTimes(1);
	batch.schedule(1);
	vi.advanceTimersByTime(65);
	expect(send).toHaveBeenCalledTimes(2);
});

test("slower repeated writes extend the delay even for a single path", () => {
	const send = vi.fn();
	const batch = editDebounce(send);
	batch.schedule(1);
	vi.advanceTimersByTime(40);
	batch.schedule(1);
	vi.advanceTimersByTime(90);
	batch.schedule(1);
	vi.advanceTimersByTime(2);
	batch.schedule(1);
	vi.advanceTimersByTime(179);
	expect(send).not.toHaveBeenCalled();
	vi.advanceTimersByTime(1);
	expect(send).toHaveBeenCalledTimes(1);
});

test("bulk and uncertain batches wait 300 ms, cancellation releases the timer", () => {
	const send = vi.fn();
	const batch = editDebounce(send);
	for (const size of [17, undefined]) {
		batch.schedule(size);
		vi.advanceTimersByTime(299);
		expect(send).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(send).toHaveBeenCalledTimes(1);
		send.mockClear();
	}
	batch.schedule(1);
	batch.cancel();
	vi.advanceTimersByTime(1000);
	expect(send).not.toHaveBeenCalled();
});

test("continuous changes still notify after two seconds", () => {
	const send = vi.fn();
	const batch = editDebounce(send);
	for (let i = 0; i < 40; i++) {
		batch.schedule(3);
		vi.advanceTimersByTime(49);
		expect(send).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
	}
	expect(send).toHaveBeenCalledTimes(1);
});
