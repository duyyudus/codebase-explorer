import { useEffect, useRef, useState } from "react";
import { intelligence } from "../../api/intelligence";
import { AiError } from "../../components/AiError";
import type { Guide, PickedWorkflow } from "../../guide";
import { useEndpointChange } from "../../state/endpoint";
import { useJob } from "../inspector/analysisJob";

type Result = {
	purpose: string;
	support: number[];
	picks: PickedWorkflow[];
	combined: PickedWorkflow[];
	cached: boolean;
	answers?: number;
	identical?: boolean;
	count: number;
};
function useCuration(
	active: boolean,
	overrideStatic: () => void,
	key?: string,
) {
	const { running } = useJob();
	const [url, destination] = useState("");
	const [models, choices] = useState<string[]>([]);
	const [model, choose] = useState("");
	const [result, set] = useState<Result>();
	const [vote, setVote] = useState(false);
	const [busy, wait] = useState(false);
	const [error, fail] = useState("");
	const ref = useRef<AbortController | null>(null);
	const options = useRef<HTMLDetailsElement>(null);
	useEffect(() => {
		if (!active) ref.current?.abort();
		return () => ref.current?.abort();
	}, [active]);
	useEndpointChange(() => {
		if (!url) return;
		ref.current?.abort();
		destination("");
		choices([]);
		choose("");
		set(undefined);
		void run("settings");
	});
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
					{
						action,
						model,
						endpoint: url,
						consent: true,
						catalogKey: key,
						votes: vote ? 3 : 1,
					},
					signal,
				);
				if (!signal.aborted) {
					set(data);
					if (options.current) options.current.open = false;
				}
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
			ref={options}
			className="curate"
			onToggle={(e) => {
				if (e.currentTarget.open && !url && !busy) void run("settings");
			}}
		>
			<summary>Compare with AI</summary>
			<p>
				Infer the application's purpose and separate primary workflows from
				supporting APIs. Share the project description and up to 256 workflow
				names, source locations, HTTP routes, entry types, README signals and
				call counts in {vote ? "three identical requests" : "one request"}.
				Review for sensitive names first.
			</p>
			<code>{url}</code>
			{busy ? (
				<button type="button" onClick={() => ref.current?.abort()}>
					Cancel {models.length ? "ranking" : "connection"}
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
					<label className="vote">
						<input
							type="checkbox"
							checked={vote}
							onChange={(e) => setVote(e.target.checked)}
						/>
						Ask three times and merge the answers. Uses three requests and helps
						only if the model varies its answers.
					</label>
					<button
						type="button"
						className="guideAction"
						disabled={!!running}
						onClick={() => {
							overrideStatic();
							void run("curate");
						}}
					>
						Share and rank workflows
					</button>
				</>
			)}
			{error && <AiError message={error} />}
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
	const [mode, chooseMode] = useState<"Static" | "AI" | "Combined">("AI");
	const { controls, result, model } = useCuration(
		active,
		() => chooseMode("AI"),
		guide.catalogKey,
	);
	const list = guide.workflows ?? [];
	const ai = mode === "Static" ? undefined : result;
	const picks = ai
		? mode === "Combined"
			? ai.combined
			: ai.picks
		: (guide.recommendations ?? []);
	const support =
		ai?.support.filter(
			(i) => !picks.some((p) => p.index === i || p.alternatives?.includes(i)),
		) ?? [];
	const staticOrder = new Map(
		guide.recommendations?.map((p, i) => [p.index, i + 1]),
	);
	const modelOrder = new Map(ai?.picks.map((p, i) => [p.index, i + 1]));
	const ranks = (index: number) =>
		[
			staticOrder.has(index) && "Static #" + staticOrder.get(index),
			modelOrder.has(index) && "AI #" + modelOrder.get(index),
		]
			.filter(Boolean)
			.join(" · ");
	const routes = (i: number) => {
		const { entry } = list[i];
		if (!entry.router) return "";
		const method = entry.label.split(" ")[0];
		if (entry.routeSuffix) return method + " …" + entry.routeSuffix;
		return (
			entry.routePaths?.map((path) => method + " " + path).join(" · ") ??
			entry.label
		);
	};
	const hits = list.flatMap((w, i) =>
		[
			w.title,
			w.reason,
			w.entry.path,
			w.capability,
			w.entry.label,
			routes(i),
			w.resource?.name,
			ai && picks.find((p) => p.index === i)?.why,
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
				{list[i].entry.router && <code>{routes(i)}</code>}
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
							<fieldset className="rankingModes">
								<legend>Workflow ranking</legend>
								{(["Static", "AI", "Combined"] as const).map((name) => (
									<button
										type="button"
										key={name}
										className="rankingChoice"
										aria-pressed={mode === name}
										onClick={() => chooseMode(name)}
									>
										{name}
									</button>
								))}
							</fieldset>
						)}
						{ai && (
							<div className="purposePlan" role="status">
								<span className="guideCaption">
									Inferred application purpose
								</span>
								<p>{ai.purpose}</p>
								<small>
									{model} · {ai.count} of {list.length} workflows reviewed{" "}
									{(ai.answers ?? 1) > 1 &&
										`· ${ai.answers} ${ai.identical ? "identical answers" : "answers merged"} `}
									{ai.cached ? "· Cached" : ""}
								</small>
								{guide.purpose && (
									<details>
										<summary>
											Project description · {guide.purpose.path} L
											{guide.purpose.line}
										</summary>
										<p>{guide.purpose.text.slice(0, 300)}</p>
									</details>
								)}
							</div>
						)}
						<h2>
							{ai
								? mode === "Combined"
									? "Combined workflows"
									: "Primary workflows"
								: "Start here"}
						</h2>
						{ai && mode === "Combined" && (
							<p>
								Actions that both rankings recommend get more weight. Related
								calls and requests to the same resource can also move up.
							</p>
						)}
						<div className="workflowList">
							{picks.map((p) => (
								<div className="actionCard" key={p.index}>
									<button type="button" onClick={() => open(p.index)}>
										<span className="guideCaption">
											{(!ai && list[p.index].resource?.name) || p.capability}
											{ai && " · " + ranks(p.index)}
										</span>
										<strong>{p.title}</strong>
										{ai && (
											<code>
												{list[p.index].entry.path} · L{list[p.index].entry.line}
											</code>
										)}
										{list[p.index].entry.router ? (
											<code>{routes(p.index)}</code>
										) : null}
										<small>{p.why}</small>
									</button>
									{p.alternatives?.length ? (
										<details>
											<summary>
												Related actions ({p.alternatives.length})
											</summary>
											{p.alternatives.map((i) => (
												<button key={i} type="button" onClick={() => open(i)}>
													<strong>{list[i].title}</strong>
													<code>
														{routes(i) || list[i].entry.label} · L
														{list[i].entry.line}
													</code>
												</button>
											))}
										</details>
									) : null}
								</div>
							))}
						</div>
						{support.length > 0 && (
							<details className="capability">
								<summary>Supporting workflows ({support.length})</summary>
								{support.map(row)}
							</details>
						)}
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
