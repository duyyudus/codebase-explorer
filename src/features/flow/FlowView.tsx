import { ArrowLeft, GitBranch } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { workspaceHeaders } from "../../api/repository";
import type { Flow, Origin } from "../../flow";
import { useRepository } from "../../state/repository";
import { useView } from "../../state/view";
import { Catalog } from "./Catalog";
import { StepDetails } from "./StepDetails";
import "./flow.css";

type Frame = {
	origin: Origin;
	index: number;
	filter: string;
	category: string;
};
const frame = (origin: Origin): Frame => ({
	origin,
	index: 0,
	filter: "",
	category: "All steps",
});
export function FlowView({
	active,
	architecture,
	initial,
	code,
}: {
	active: boolean;
	initial: number;
	architecture: (role: string) => void;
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
		return list;
	}, [repo]);
	const start =
		options.find(
			(f) =>
				f.path === source?.path &&
				f.line <= source.line &&
				f.end >= source.line,
		) ?? options.find((f) => f.path === sel);
	const [index, select] = useState(initial);
	const [position, focus] = useState(0);
	const [state, save] = useState<{ repo: typeof repo; frames: Frame[] }>({
		repo,
		frames: [],
	});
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
			save({ repo, frames: [] });
			select(-1);
			show(undefined);
			choose(false);
		}
	}, [repo, state.repo]);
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

	function replace(next: Frame[]) {
		save({ repo, frames: next });
		choose(false);
	}
	function pick(f: Origin) {
		replace([frame({ path: f.path, symbol: f.symbol })]);
		search("");
	}
	const picker = (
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
	);
	if (!current || !origin || !path)
		return (
			<article className="flowView guide" aria-label="Workflow catalog">
				<div className="guideBody">
					<div className="flowHead">
						<h1>Workflows</h1>
						{picker}
					</div>
					<Catalog
						position={position}
						focus={focus}
						architecture={architecture}
						active={active}
						index={index}
						select={select}
						code={code}
						pick={pick}
					/>
				</div>
			</article>
		);
	const data =
		result?.origin.path === path && result.origin.symbol === origin.symbol
			? result
			: undefined;
	const step = data?.steps[current.index];
	const update = (
		index: number,
		filter = current.filter,
		category = current.category,
	) => replace([...frames.slice(0, -1), { origin, index, filter, category }]);
	const visible =
		data?.steps
			.map((s, i) => ({ s, i }))
			.filter(
				({ s }) =>
					current.category === "All steps" ||
					(current.category === "Linked calls"
						? !!s.link?.target
						: s.kind === current.category),
			)
			.filter(({ s }) =>
				`${s.name} ${s.kind} ${s.source} ${s.line}`
					.toLowerCase()
					.includes(current.filter.toLowerCase()),
			) ?? [];
	return (
		<article className="flowView" aria-label="Flow explorer">
			<button type="button" className="guideAction" onClick={() => replace([])}>
				← {index >= 0 ? "Workflow overview" : "All workflows"}
			</button>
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
				{picker}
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
							<div className="stepFilter">
								<select
									aria-label="Step kind"
									value={current.category}
									onChange={(e) =>
										update(current.index, current.filter, e.target.value)
									}
								>
									{[
										"All steps",
										"Linked calls",
										"Loop",
										"Branch",
										"Call",
										"Callback",
										"Update",
										"Exit",
									].map((k) => (
										<option key={k}>{k}</option>
									))}
								</select>
								<input
									aria-label="Filter flow steps"
									placeholder={`Filter ${data.steps.length} steps by call, kind or line…`}
									value={current.filter}
									onChange={(e) => update(current.index, e.target.value)}
								/>
							</div>
							<div className="stepRows" key={`${path}:${origin.symbol}`}>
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
										{current.filter || current.category !== "All steps"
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
