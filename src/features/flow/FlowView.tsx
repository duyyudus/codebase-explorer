import { ArrowDownRight, ArrowLeft, GitBranch } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { workspaceHeaders } from "../../api/repository";
import type { Flow, Origin, Step } from "../../flow";
import { componentName } from "../../guide";
import { useRepository } from "../../state/repository";
import { useView } from "../../state/view";
import "./flow.css";

type Frame = { origin: Origin; index: number; filter: string };
const frame = (origin: Origin): Frame => ({ origin, index: 0, filter: "" });
export function FlowView({
	active,
	code,
}: {
	active: boolean;
	code: () => void;
}) {
	const { repo } = useRepository();
	const { sel, source } = useView();
	const options = useMemo(() => {
		const list = Object.entries(repo.analysis).flatMap(([path, a]) =>
			a.sourceHash
				? a.definitions.flatMap((d, symbol) =>
						d.kind === "function" || d.kind === "method"
							? [{ path, symbol, name: d.name, line: d.line, end: d.endLine }]
							: [],
					)
				: [],
		);
		const rank = (f: (typeof list)[number]) =>
			Number(f.name === "main") * 4 +
			Number(/\/(simple|minimal|basic)\./.test(f.path)) * 3 -
			Number(/(^|\/)(vendor|tests?)\//.test(f.path)) * 6;
		return list.sort((a, b) => rank(b) - rank(a));
	}, [repo]);
	const start =
		options.find(
			(f) =>
				f.path === source?.path &&
				f.line <= source.line &&
				f.end >= source.line,
		) ??
		options.find((f) => f.path === sel) ??
		options[0];
	const [state, save] = useState({ repo, frames: start ? [frame(start)] : [] });
	const [query, search] = useState("");
	const [choosing, choose] = useState(false);
	const [result, show] = useState<Flow>();
	const [error, fail] = useState(false);
	const [retry, attempt] = useState(0);
	const frames = state.frames;
	const current = frames.at(-1);
	const origin = current?.origin;
	const path = origin?.path;
	const hash = path ? repo.analysis[path]?.sourceHash : undefined;
	const choices = useMemo(
		() =>
			options
				.filter((f) =>
					`${f.path} ${f.name}`.toLowerCase().includes(query.toLowerCase()),
				)
				.slice(0, 60),
		[options, query],
	);
	useEffect(() => {
		if (state.repo !== repo) {
			save({ repo, frames: start ? [frame(start)] : [] });
			show(undefined);
			choose(false);
		}
	}, [repo, state.repo, start]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: retry refreshes the request.
	useEffect(() => {
		if (!origin || !hash || state.repo !== repo) return;
		const ctrl = new AbortController();
		show(undefined);
		fail(false);
		const params = new URLSearchParams({
			path: origin.path,
			symbol: String(origin.symbol),
			hash,
		});
		fetch(`/api/flow?${params}`, {
			headers: { ...workspaceHeaders(), "x-explorer": "flow" },
			signal: ctrl.signal,
		})
			.then((r) => {
				if (!r.ok) throw Error();
				return r.json();
			})
			.then((data) => {
				if (!ctrl.signal.aborted) show(data);
			})
			.catch(() => {
				if (!ctrl.signal.aborted) fail(true);
			});
		return () => ctrl.abort();
	}, [origin, hash, repo, state.repo, retry]);
	if (!current || !origin || !path)
		return (
			<article className="flowView">
				<h2>Flow</h2>No indexed functions or methods.
			</article>
		);
	const data =
		result?.origin.path === path && result.origin.symbol === origin.symbol
			? result
			: undefined;
	const step = data?.steps[current.index];
	function replace(next: Frame[]) {
		save({ repo, frames: next });
		choose(false);
	}
	function pick(f: Origin) {
		replace([frame({ path: f.path, symbol: f.symbol })]);
		search("");
	}
	const update = (index: number, filter = current.filter) =>
		replace([...frames.slice(0, -1), { origin, index, filter }]);
	const visible =
		data?.steps
			.map((s, i) => ({ s, i }))
			.filter(({ s }) =>
				`${s.name} ${s.kind} ${s.source} ${s.line}`
					.toLowerCase()
					.includes(current.filter.toLowerCase()),
			) ?? [];
	return (
		<article className="flowView" aria-label="Flow explorer">
			<div className="flowHead">
				<div>
					<div className="guideCaption">
						<GitBranch size={16} /> Static flow
					</div>
					<h1>
						{data?.owner ??
							repo.analysis[path]?.definitions[origin.symbol]?.name}
					</h1>
					<code>{path}</code>
				</div>
				<div className="flowStart">
					<button
						className="guideAction"
						type="button"
						onClick={() => choose(!choosing)}
						aria-expanded={choosing}
					>
						Choose function
					</button>
					{choosing && (
						<section>
							<input
								aria-label="Find a function"
								placeholder="Function name or path…"
								value={query}
								onChange={(e) => search(e.target.value)}
							/>
							{start && (
								<button type="button" onClick={() => pick(start)}>
									Start from {start.name} · {start.path}
								</button>
							)}
							{choices.map((f) => (
								<button
									key={`${f.path}:${f.symbol}`}
									type="button"
									onClick={() => pick(f)}
								>
									{f.name}
									<code>
										{f.path} · L{f.line}
									</code>
								</button>
							))}
							{!choices.length && <p>No matching functions</p>}
						</section>
					)}
				</div>
			</div>
			<p>
				Source order · Branches, callbacks and loops show possible paths. No
				runtime trace was recorded.
			</p>
			{frames.length > 1 && (
				<div className="flowTrail">
					<button type="button" onClick={() => replace(frames.slice(0, -1))}>
						<ArrowLeft size={14} /> Caller
					</button>
					{frames.map((f, i) => (
						<button
							type="button"
							key={`${f.origin.path}:${f.origin.symbol}`}
							onClick={() => replace(frames.slice(0, i + 1))}
						>
							{repo.analysis[f.origin.path]?.definitions[f.origin.symbol]?.name}{" "}
							{i < frames.length - 1 ? "→" : ""}
						</button>
					))}
				</div>
			)}
			{error ? (
				<button type="button" onClick={() => attempt(retry + 1)}>
					Could not load flow. Retry
				</button>
			) : !data ? (
				<p role="status">Linking calls across components…</p>
			) : (
				<>
					{data.partial && (
						<p role="alert">
							Partial function · parser errors or step limit reached.
						</p>
					)}
					<div className="flowGrid">
						<section className="flowList">
							<input
								aria-label="Filter flow steps"
								placeholder={`Filter ${data.steps.length} steps by call, kind or line…`}
								value={current.filter}
								onChange={(e) => update(current.index, e.target.value)}
							/>
							<div key={`${path}:${origin.symbol}`}>
								{visible.map(({ s, i }) => (
									<button
										type="button"
										key={`${s.kind}:${s.line}:${s.column}:${s.name}`}
										aria-pressed={i === current.index}
										onClick={() => update(i)}
									>
										<small>{i + 1}</small>
										<span>
											<b>{s.name}</b>
											<code>{s.source}</code>
										</span>
										<em>
											{s.kind} · L{s.line}
										</em>
									</button>
								))}
								{!visible.length && (
									<p>
										{current.filter
											? "No matching steps"
											: "No supported steps in this function."}
									</p>
								)}
							</div>
						</section>
						{step && (
							<StepDetails
								key={`${path}:${origin.symbol}:${current.index}`}
								step={step}
								flow={data}
								active={active}
								code={code}
								index={current.index}
								follow={(target) => {
									const seen = frames.findIndex(
										(f) =>
											f.origin.path === target.path &&
											f.origin.symbol === target.symbol,
									);
									replace(
										seen < 0
											? [...frames, frame(target)]
											: frames.slice(0, seen + 1),
									);
								}}
							/>
						)}
					</div>
				</>
			)}
		</article>
	);
}
function StepDetails({
	step: s,
	flow,
	index,
	follow,
}: {
	step: Step;
	flow: Flow;
	index: number;
	follow: (o: Origin) => void;
	active: boolean;
	code: () => void;
}) {
	const t = s.link?.target;
	return (
		<section className="stepDetails">
			<div className="guideCaption">
				Step {index + 1} · {s.kind}
			</div>
			<h2>{s.name}</h2>
			<p>
				{componentName(flow.origin.path)} / {flow.owner}
			</p>
			<pre>{s.source}</pre>
			<dl>
				<dt>Input expression</dt>
				<dd>{s.input || "No explicit input"}</dd>
				<dt>Output or use</dt>
				<dd>{s.output || "No explicit assignment"}</dd>
			</dl>
			{s.guards.length > 0 && (
				<>
					<h3>Enclosing control</h3>
					{s.guards.map((g) => (
						<code key={g.line + g.text}>
							L{g.line} · {g.text}
						</code>
					))}
				</>
			)}
			{t?.symbol !== undefined && (
				<button
					className="guideAction"
					type="button"
					onClick={() => follow({ path: t.path, symbol: t.symbol as number })}
				>
					<ArrowDownRight size={16} />
					Follow {t.name} · {s.link?.confidence}
				</button>
			)}
		</section>
	);
}
