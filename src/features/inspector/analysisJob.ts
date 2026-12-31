import { createContext, useContext, useEffect, useRef, useState } from "react";
import { intelligence } from "../../api/intelligence";
import type { Overview } from "../../guide";
import type { Depth, Explanation } from "../../intelligence";
import { useRepository } from "../../state/repository";
import { useView } from "../../state/view";
import { overview } from "../architecture/overview";

type Request = { path: string; mode: Depth; model: string; endpoint: string };
type Job = Request & {
	id: string;
	message: string;
	paused: boolean;
	result?: Explanation;
	error?: string;
	reused: number;
};
export function useAnalysisJob() {
	const { repo } = useRepository();
	const sel = useView((s) => s.sel);
	const [summary, remember] = useState<Overview>();
	const [job, setJob] = useState<Job>();
	const active = useRef<AbortController | null>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the snapshot identity defines the lifetime of this job.
	useEffect(() => {
		setJob(undefined);
		remember(undefined);
		return () => {
			active.current?.abort();
			active.current = null;
		};
	}, [repo]);
	const running = job && !job.result && !job.error ? job.id : undefined;
	useEffect(() => {
		if (!running || !sel) return;
		const signal = active.current?.signal;
		if (signal)
			void intelligence(
				{ action: "focus", id: running, path: sel },
				signal,
			).catch(() => {});
	}, [running, sel]);
	async function start(req: Request, refresh = false) {
		if (active.current) return;
		const id = crypto.randomUUID();
		const controller = new AbortController();
		active.current = controller;
		const { endpoint, model, mode, path } = req;
		setJob({
			endpoint,
			model,
			path,
			mode,
			id,
			message: "Building static call graph…",
			paused: false,
			reused: 0,
		});
		try {
			const result = await intelligence<Explanation>(
				{
					action: "generate",
					id,
					endpoint,
					model,
					consent: true,
					selection: { mode, path },
					refresh,
				},
				controller.signal,
				(message) => {
					setJob((j) =>
						j?.id === id
							? {
									...j,
									message,
									reused: j.reused + Number(message.startsWith("Reused ")),
								}
							: j,
					);
				},
			);
			if (!path && !controller.signal.aborted)
				remember(overview(result, model));
			setJob((j) => (j?.id === id ? { ...j, result } : j));
		} catch (e) {
			if (!controller.signal.aborted)
				setJob((j) =>
					j?.id === id
						? {
								...j,
								error: e instanceof Error ? e.message : "Generation failed.",
							}
						: j,
				);
		} finally {
			if (active.current === controller) active.current = null;
		}
	}
	async function pause() {
		if (!job || !active.current) return;
		const paused = !job.paused;
		try {
			await intelligence(
				{ action: paused ? "pause" : "resume", id: job.id },
				active.current.signal,
			);
			setJob((j) => (j?.id === job.id ? { ...j, paused } : j));
		} catch {
			setJob((j) =>
				j?.id === job.id
					? { ...j, message: "Could not change pause state. Try again." }
					: j,
			);
		}
	}
	function dismiss() {
		active.current?.abort();
		active.current = null;
		setJob(undefined);
	}
	return { summary, remember, job, start, pause, dismiss, running };
}
export const AnalysisContext = createContext<ReturnType<
	typeof useAnalysisJob
> | null>(null);
export function useJob() {
	const value = useContext(AnalysisContext);
	if (!value) throw Error("Missing analysis context");
	return value;
}
