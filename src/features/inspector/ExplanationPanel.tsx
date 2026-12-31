import { useEffect, useRef, useState } from "react";
import { intelligence } from "../../api/intelligence";
import {
	budgets,
	type Explanation,
	type Understanding,
} from "../../intelligence";
import { openSource } from "../../state/actions";
import { useRepository } from "../../state/repository";

export function ExplanationPanel({ path }: { path: string }) {
	const { repo } = useRepository();
	const file = repo.analysis[path];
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
	async function run(
		action: "settings" | "models" | "generate",
		refresh = false,
	) {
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
				show(
					await intelligence<Explanation>(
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
					),
				);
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
							{!progress && (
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
			{error && <p role="alert">{error}</p>}
			{result && <Answer result={result} />}
		</details>
	);
}
function UnderstandingCoverage({ data: c }: { data: Understanding }) {
	return (
		<section className="understanding">
			<strong>Understanding coverage</strong>
			<dl>
				<dt>Package groups</dt>
				<dd>
					{c.packages.length} / {c.eligible}
				</dd>
				<dt>Files with evidence</dt>
				<dd>
					{c.files} / {c.indexed}
				</dd>
				<dt>Files summarized</dt>
				<dd>{c.anchors}</dd>
				<dt>Functions sampled</dt>
				<dd>{c.functions}</dd>
				<dt>Static paths</dt>
				<dd>
					{c.paths} · {c.hops} calls
				</dd>
			</dl>
			<details>
				<summary>Sampled groups</summary>
				{c.packages.map((p) => (
					<code key={p}>{p === "." ? "Root files" : p}</code>
				))}
			</details>
		</section>
	);
}
function Answer({ result }: { result: Explanation }) {
	return (
		<>
			<h3>Model interpretation</h3>
			{result.coverage && <UnderstandingCoverage data={result.coverage} />}
			{result.total !== undefined && (
				<small>
					{result.total} {result.total === 1 ? "summary" : "summaries"} ·{" "}
					{result.hits} reused
				</small>
			)}
			<p>{result.summary}</p>
			{result.sampled && <small>Based on selected excerpts</small>}
			<h3>Source evidence</h3>
			{result.citations.map((c) => (
				<button
					key={`${c.path}:${c.line}`}
					type="button"
					onClick={() => openSource(c.path, c.line)}
				>
					<b>
						{c.path} · L{c.line}
					</b>
					<code>
						{c.kind} · {c.text}
					</code>
				</button>
			))}
			{result.children?.map((child) => (
				<details key={child.subject}>
					<summary>{child.subject}</summary>
					<Answer result={child} />
				</details>
			))}
		</>
	);
}
