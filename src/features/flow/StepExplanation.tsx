import { useEffect, useRef, useState } from "react";
import { intelligence } from "../../api/intelligence";
import { AiError } from "../../components/AiError";
import type { Origin } from "../../flow";
import type { Explanation } from "../../intelligence";
import { useEndpointChange } from "../../state/endpoint";
import { useRepository } from "../../state/repository";
import { useJob } from "../inspector/analysisJob";

export function StepExplanation({
	flow,
	workflow,
	index,
	active,
	jump,
}: {
	flow: { origin: Origin };
	workflow?: number;
	index?: number;
	active: boolean;
	jump: (path: string, line: number) => void;
}) {
	const { repo } = useRepository();
	const { running } = useJob();
	const [endpoint, show] = useState("");
	const [models, setModels] = useState<string[]>([]);
	const [model, select] = useState("");
	const [result, answer] = useState<Explanation>();
	const [busy, status] = useState("");
	const [error, fail] = useState("");
	const request = useRef<AbortController | null>(null);
	useEffect(() => {
		if (!active) request.current?.abort();
		return () => request.current?.abort();
	}, [active]);
	useEndpointChange(() => {
		if (!endpoint) return;
		request.current?.abort();
		show("");
		setModels([]);
		select("");
		answer(undefined);
		void run("settings");
	});
	async function run(action: "settings" | "models" | "generate") {
		const ctrl = new AbortController();
		request.current = ctrl;
		const signal = ctrl.signal;
		status(action === "generate" ? "Explaining step…" : "Loading…");
		fail("");
		try {
			if (action === "settings") {
				const info = await intelligence<{ url: string; model?: string }>(
					{ action },
					signal,
				);
				show(info.url);
				if (info.model) {
					setModels([info.model]);
					select(info.model);
				}
			} else if (action === "models") {
				const info = await intelligence<{ models: string[] }>(
					{ action },
					signal,
				);
				setModels(info.models);
				select(info.models[0]);
			} else {
				const result = await intelligence<Explanation>(
					{
						action,
						endpoint,
						model,
						consent: true,
						selection: {
							path: flow.origin.path,
							symbol: flow.origin.symbol,
							mode: "direct",
						},
						step: index,
						workflow,
						hash: repo.analysis[flow.origin.path].sourceHash,
					},
					signal,
					status,
				);
				if (!signal.aborted) answer(result);
			}
		} catch (e) {
			if (!signal.aborted)
				fail(e instanceof Error ? e.message : "Unable to explain step.");
		} finally {
			if (request.current === ctrl) status("");
		}
	}
	return (
		<details
			className="explain"
			onToggle={(e) => {
				if (e.currentTarget.open && !endpoint && !busy) void run("settings");
			}}
		>
			<summary>
				{workflow === undefined
					? "Explain step with AI"
					: "Interpret workflow with AI"}
			</summary>
			{endpoint && (
				<>
					<code>{endpoint}</code>
					{models.length > 0 ? (
						<>
							<label>
								Model
								<select
									value={model}
									disabled={!!busy}
									onChange={(e) => {
										select(e.target.value);
										answer(undefined);
									}}
								>
									{models.map((m) => (
										<option key={m}>{m}</option>
									))}
								</select>
							</label>
							<p>
								{workflow === undefined
									? "Shares nearby source, enclosing conditions, paths and a target excerpt when available."
									: "Shares sampled source lines, paths, inferred roles and workflow labels."}{" "}
								Check for secrets first.
							</p>
							{!busy && !result && (
								<button
									className="guideAction"
									type="button"
									disabled={!!running}
									onClick={() => run("generate")}
								>
									{running
										? "Repository analysis running"
										: workflow === undefined
											? "Share and explain step"
											: "Share and interpret workflow"}
								</button>
							)}
						</>
					) : (
						!busy && (
							<button
								className="guideAction"
								type="button"
								onClick={() => run("models")}
							>
								Connect to model
							</button>
						)
					)}
				</>
			)}
			{!endpoint && !busy && (
				<button type="button" onClick={() => run("settings")}>
					Load settings
				</button>
			)}
			{busy && (
				<div role="status">
					{busy}
					<button type="button" onClick={() => request.current?.abort()}>
						Cancel
					</button>
				</div>
			)}
			{error && <AiError message={error} />}
			{result && (
				<>
					<h3>
						Model interpretation {result.hits ? <small>Cached</small> : null}
					</h3>
					<p>{result.summary}</p>
					<div className="flowSources">
						{result.citations.map((c) => (
							<button
								key={`${c.path}:${c.line}`}
								type="button"
								onClick={() => jump(c.path, c.line)}
							>
								{c.path} · L{c.line}
							</button>
						))}
					</div>
				</>
			)}
		</details>
	);
}
