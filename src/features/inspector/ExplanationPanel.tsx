import { useEffect, useRef, useState } from "react";
import { intelligence } from "../../api/intelligence";
import { AiError } from "../../components/AiError";
import { budgets, type Depth, type Explanation } from "../../intelligence";
import { overview } from "../../overview";
import { useEndpointChange } from "../../state/endpoint";
import { useRepository } from "../../state/repository";
import { Answer } from "./AnalysisStatus";
import { useJob } from "./analysisJob";

export function ExplanationPanel({ path }: { path: string }) {
	const { repo } = useRepository();
	const file = repo.analysis[path];
	const { start, running, job, remember } = useJob();
	const [url, setUrl] = useState("");
	const [models, setModels] = useState<string[]>([]);
	const [model, choose] = useState("");
	const [mode, setMode] = useState("direct");
	const [symbol, select] = useState("");
	const [result, show] = useState<Explanation>();
	const [error, fail] = useState("");
	const [progress, status] = useState("");
	const request = useRef<AbortController | null>(null);
	const previous = useRef(repo);
	useEffect(() => {
		if (previous.current !== repo) {
			previous.current = repo;
			show(undefined);
			select("");
			fail("");
		}
		return () => request.current?.abort();
	}, [repo]);
	useEndpointChange(() => {
		if (!url) return;
		request.current?.abort();
		setUrl("");
		setModels([]);
		choose("");
		show(undefined);
		void run("settings");
	});
	async function run(
		action: "settings" | "models" | "generate",
		refresh = false,
	) {
		if (action === "generate" && Object.hasOwn(budgets, mode)) {
			show(undefined);
			void start({ endpoint: url, model, path, mode: mode as Depth });
			return;
		}
		const controller = new AbortController();
		request.current = controller;
		fail("");
		status(
			action === "generate" ? "Generating explanation…" : "Loading settings…",
		);
		const signal = controller.signal;
		try {
			if (action === "settings") {
				const info = await intelligence<{ url: string; model?: string }>(
					{ action },
					signal,
				);
				setUrl(info.url);
				if (info.model) {
					setModels([info.model]);
					choose(info.model);
				}
			} else if (action === "models") {
				const data = await intelligence<{ models: string[] }>(
					{ action },
					signal,
				);
				setModels(data.models);
				choose(data.models[0]);
			} else {
				show(undefined);
				const answer = await intelligence<Explanation>(
					{
						action,
						endpoint: url,
						consent: true,
						refresh,
						model,
						selection: {
							mode: symbol ? "direct" : mode,
							path,
							symbol: symbol === "" ? undefined : Number(symbol),
						},
						hash: file?.sourceHash,
					},
					signal,
					status,
				);
				if (!signal.aborted) {
					show(answer);
					if (!path) remember(overview(answer, model));
				}
			}
		} catch (e) {
			if (!signal.aborted)
				fail(e instanceof Error ? e.message : "Request failed.");
		} finally {
			if (request.current === controller) status("");
		}
	}
	return (
		<details
			className="explain"
			onToggle={(e) => {
				if (e.currentTarget.open && !url && !progress) void run("settings");
			}}
		>
			<summary>Explain with AI</summary>
			{url && (
				<>
					<p>Destination</p>
					<code>{url}</code>
					{!models.length ? (
						<button
							type="button"
							disabled={!!progress}
							onClick={() => run("models")}
						>
							Connect to model
						</button>
					) : (
						<>
							<label>
								Model
								<select
									value={model}
									disabled={!!progress}
									onChange={(e) => {
										choose(e.target.value);
										show(undefined);
									}}
								>
									{models.map((m) => (
										<option key={m}>{m}</option>
									))}
								</select>
							</label>
							{file && (
								<label>
									Scope
									<select
										value={symbol}
										disabled={!!progress}
										onChange={(e) => {
											select(e.target.value);
											show(undefined);
										}}
									>
										<option value="">Whole file</option>
										{file.definitions.map((d, i) => (
											<option key={`${d.line}:${d.column}:${d.name}`} value={i}>
												{d.name} · L{d.line}
											</option>
										))}
									</select>
								</label>
							)}
							{!symbol && (
								<label>
									Depth
									<select
										value={mode}
										disabled={!!progress}
										onChange={(e) => {
											setMode(e.target.value);
											show(undefined);
										}}
									>
										<option value="direct">
											Quick explanation · 1 request
										</option>
										<option value="hierarchy">
											{file ? "Hierarchical summary" : "Overview"} · up to{" "}
											{file ? 2 : 7} requests
										</option>
										{!file &&
											Object.entries(budgets).map(([name, max]) => (
												<option key={name} value={name}>
													{name[0].toUpperCase() + name.slice(1)}
													{name === "standard" ? " (recommended)" : ""} · up to{" "}
													{max} requests
												</option>
											))}
										{file && (
											<option value="component">
												Dependency component · up to 3 requests
											</option>
										)}
									</select>
								</label>
							)}
							{!file && Object.hasOwn(budgets, mode) && (
								<p>
									Samples packages and resolved calls. Larger runs can take
									minutes or hours. Even Comprehensive is sampled.
								</p>
							)}
							{!symbol && mode === "component" && (
								<p>Includes related files across folders.</p>
							)}
							<p>
								Generating shares sampled source, paths and dependency details
								with this endpoint. Check for secrets first.
							</p>
							{!progress && !running && (
								<button
									type="button"
									className="viewSource"
									onClick={() => run("generate", !!result)}
								>
									{result ? "Regenerate" : "Share and explain"}
								</button>
							)}
						</>
					)}
				</>
			)}
			{progress && (
				<div role="status">
					{progress}{" "}
					<button type="button" onClick={() => request.current?.abort()}>
						Cancel
					</button>
				</div>
			)}
			{error && <AiError message={error} />}
			{result && <Answer result={result} />}
			{result && !file && !running && !job && (
				<button
					type="button"
					onClick={() =>
						start({ endpoint: url, model, path, mode: "standard" })
					}
				>
					Continue with Standard · up to 48 requests
				</button>
			)}
		</details>
	);
}
