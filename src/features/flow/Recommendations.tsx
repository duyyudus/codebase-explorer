import { useEffect, useRef, useState } from "react";
import { intelligence } from "../../api/intelligence";
import type { Guide, PickedWorkflow } from "../../guide";
import { useJob } from "../inspector/analysisJob";

type Result = { picks: PickedWorkflow[]; cached: boolean; count: number };
function useCuration(active: boolean, key?: string) {
	const { running } = useJob();
	const [url, destination] = useState("");
	const [models, choices] = useState<string[]>([]);
	const [model, choose] = useState("");
	const [result, set] = useState<Result>();
	const [busy, wait] = useState(false);
	const [error, fail] = useState("");
	const ref = useRef<AbortController | null>(null);
	useEffect(() => {
		if (!active) ref.current?.abort();
		return () => ref.current?.abort();
	}, [active]);
	async function run(action: "settings" | "models" | "curate") {
		const controller = new AbortController();
		ref.current = controller;
		const { signal } = controller;
		wait(true);
		fail("");
		try {
			if (action === "settings") {
				const info = await intelligence<{ url: string; model?: string }>(
					{ action },
					signal,
				);
				destination(info.url);
				if (info.model) {
					choices([info.model]);
					choose(info.model);
				}
			} else if (action === "models") {
				const info = await intelligence<{ models: string[] }>(
					{ action },
					signal,
				);
				choices(info.models);
				choose(info.models[0]);
			} else {
				const data = await intelligence<Result>(
					{ action, model, endpoint: url, consent: true, catalogKey: key },
					signal,
				);
				if (!signal.aborted) set(data);
			}
		} catch (e) {
			if (!signal.aborted)
				fail(e instanceof Error ? e.message : "Could not rank workflows.");
		} finally {
			if (ref.current === controller) wait(false);
		}
	}
	const controls = (
		<details
			className="curate"
			onToggle={(e) => {
				if (e.currentTarget.open && !url && !busy) void run("settings");
			}}
		>
			<summary>Compare with AI</summary>
			<p>
				Share the project description and up to 128 workflow names, source
				locations and step counts in one request. Review for sensitive names
				first.
			</p>
			<code>{url}</code>
			{busy ? (
				<button type="button" onClick={() => ref.current?.abort()}>
					Cancel ranking
				</button>
			) : !url ? (
				<button type="button" onClick={() => run("settings")}>
					Load settings
				</button>
			) : !models.length ? (
				<button type="button" onClick={() => run("models")}>
					Connect to model
				</button>
			) : (
				<>
					<label>
						Model{" "}
						<select
							value={model}
							onChange={(e) => {
								choose(e.target.value);
								set(undefined);
							}}
						>
							{models.map((m) => (
								<option key={m}>{m}</option>
							))}
						</select>
					</label>
					<button
						type="button"
						className="guideAction"
						disabled={!!running}
						onClick={() => run("curate")}
					>
						Share and rank workflows
					</button>
				</>
			)}
			{error && <p role="alert">{error}</p>}
		</details>
	);
	return { controls, result, model };
}
export function Recommendations({
	guide,
	active,
	open,
}: {
	guide: Guide;
	active: boolean;
	open: (i: number) => void;
}) {
	const [query, search] = useState("");
	const [manual, override] = useState(false);
	const { controls, result, model } = useCuration(active, guide.catalogKey);
	const list = guide.workflows ?? [];
	const ai = manual ? undefined : result;
	const picks = ai?.picks ?? guide.recommendations ?? [];
	const hits = list.flatMap((w, i) =>
		[
			w.title,
			w.reason,
			w.entry.path,
			w.capability,
			w.entry.label,
			ai?.picks.find((p) => p.index === i)?.title,
		]
			.join(" ")
			.toLowerCase()
			.includes(query.toLowerCase())
			? [i]
			: [],
	);
	const groups = new Map<string, number[]>();
	for (const i of hits) {
		const group = list[i].capability ?? "Other";
		const members = groups.get(group) ?? [];
		members.push(i);
		groups.set(group, members);
	}
	const row = (i: number) => (
		<button type="button" key={i} className="guideLink" onClick={() => open(i)}>
			<span>
				{list[i].title}
				{list[i].internal ? " · Internal operation" : ""}
				<code>
					{list[i].entry.path} · L{list[i].entry.line}
				</code>
			</span>
		</button>
	);
	return (
		<>
			<input
				aria-label="Find workflows"
				type="search"
				value={query}
				onChange={(e) => search(e.target.value)}
				placeholder="Search actions, routes, capabilities or files…"
			/>
			{!hits.length && (
				<p>
					{list.length
						? "No matching workflows."
						: "No recognized workflows. Choose a function to explore its steps."}
				</p>
			)}
			{query ? (
				<div className="workflowList">{hits.map(row)}</div>
			) : (
				list.length > 0 && (
					<>
						{guide.catalogKey && controls}
						{result && (
							<button
								type="button"
								className="guideAction"
								onClick={() => override(!manual)}
							>
								{manual ? "Show AI suggestions" : "Show static ranking"}
							</button>
						)}
						<h2>{ai ? "AI suggestions" : "Start here"}</h2>
						{ai && (
							<p>
								{model} · {ai.count} candidates {ai.cached ? "· Cached" : ""} ·
								Suggested labels appear above indexed names.
							</p>
						)}
						<div className="workflowList">
							{picks.map((p) => (
								<button
									type="button"
									key={p.index}
									onClick={() => open(p.index)}
								>
									<span className="guideCaption">{p.capability}</span>
									<strong>{p.title}</strong>
									{ai && <code>{list[p.index].title}</code>}
									<small>{p.why}</small>
								</button>
							))}
						</div>
						<h2>Browse by capability</h2>
						{[...groups]
							.sort(([a], [b]) => a.localeCompare(b))
							.map(([name, ids]) => (
								<details className="capability" key={name}>
									<summary>
										{name} · {ids.length}
									</summary>
									{ids.map(row)}
								</details>
							))}
						<details className="capability">
							<summary>
								All entry points ·{" "}
								{hits.filter((i) => !list[i].internal).length}
							</summary>
							{hits.filter((i) => !list[i].internal).map(row)}
						</details>
					</>
				)
			)}
		</>
	);
}
