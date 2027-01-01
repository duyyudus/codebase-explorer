import { useState } from "react";
import type { Origin } from "../../flow";
import { componentName, type Location } from "../../guide";
import { reveal } from "../../state/actions";
import { useRepository } from "../../state/repository";
import { useGuide } from "../architecture/useGuide";
import { StepExplanation } from "./StepExplanation";

export function Catalog({
	active,
	code,
	pick,
	index,
	select,
	architecture,
	position,
	focus,
}: {
	active: boolean;
	code: () => void;
	pick: (f: Origin) => void;
	index: number;
	select: (i: number) => void;
	position: number;
	focus: (position: number) => void;
	architecture?: (role: string) => void;
}) {
	const { repo } = useRepository();
	const { guide, error, reload } = useGuide();
	const [query, search] = useState("");

	const jump = (path: string, line: number) => {
		code();
		reveal(path, line);
	};
	function origin({ path, line }: Location) {
		const symbol = repo.analysis[path]?.definitions.findIndex(
			(d) => d.line === line && ["function", "method"].includes(d.kind),
		);
		return symbol >= 0 ? { path, symbol } : undefined;
	}
	if (error)
		return (
			<button type="button" onClick={reload}>
				Discovery failed. Retry
			</button>
		);
	if (!guide) return <p role="status">Finding workflows…</p>;
	const list = guide.workflows ?? [];
	const workflow = list[index];
	if (!workflow) {
		const hits = list.filter((w) =>
			[w.title, w.reason, w.entry.path]
				.join(" ")
				.toLowerCase()
				.includes(query.toLowerCase()),
		);
		return (
			<>
				<p>
					Start with a declared command, a client request or an indexed entry
					point.
				</p>
				<input
					aria-label="Find workflows"
					type="search"
					value={query}
					onChange={(e) => search(e.target.value)}
					placeholder="Search by action, route or file…"
				/>
				{!hits.length && (
					<p>
						{list.length
							? "No matching workflows."
							: "No recognized workflows. Choose a function to explore its steps."}
					</p>
				)}
				<div className="workflowList">
					{hits.map((w) => (
						<button
							type="button"
							key={w.entry.path + w.entry.line + w.title}
							onClick={() => {
								focus(0);
								select(list.indexOf(w));
							}}
						>
							<strong>{w.title}</strong>
							<code>
								{w.reason === w.entry.label &&
								w.title.toLowerCase() === w.reason.toLowerCase()
									? w.entry.path
									: w.reason}
							</code>
						</button>
					))}
				</div>
			</>
		);
	}
	const step = workflow.steps[position] ?? workflow.steps[0];
	const target = origin(step),
		entry = origin(workflow.entry);
	const role = guide.roles?.[step.path] ?? componentName(step.path);
	return (
		<>
			<button className="guideAction" type="button" onClick={() => select(-1)}>
				← All workflows
			</button>
			<h2>{workflow.title}</h2>
			<p>
				{workflow.reason} · Sampled calls may be siblings, branches or
				callbacks. No runtime trace.
			</p>
			<div className="guidePair">
				<section>
					{workflow.steps.map((s, i) => (
						<button
							type="button"
							key={s.path + s.line + ":" + s.via?.path + ":" + s.via?.line}
							className="guideLink"
							aria-pressed={s === step}
							onClick={() => focus(i)}
						>
							<b>{i + 1}</b>
							<span>
								{s.label}
								<code>
									{s.via ? "From " + s.via.label + " · L" + s.via.line : s.path}
								</code>
							</span>
						</button>
					))}
				</section>
				<section>
					<div className="guideCaption">{role}</div>
					<h2>{step.label}</h2>
					{[...(step.via ? [step.via] : []), step].map((s) => (
						<button
							type="button"
							key={s.path + s.line}
							className="guideLink"
							onClick={() => jump(s.path, s.line)}
						>
							<span>
								{s === step ? "Open source" : "Call site"} ↗
								<code>
									{s.path} · L{s.line}
								</code>
							</span>
						</button>
					))}
					{target && (
						<button
							type="button"
							className="guideAction"
							onClick={() => pick(target)}
						>
							Explore function steps →
						</button>
					)}
					{architecture && (
						<button
							type="button"
							className="guideLink"
							onClick={() => architecture(role)}
						>
							View {role} in Architecture →
						</button>
					)}
					{entry && (
						<StepExplanation
							key={index}
							flow={{ origin: entry }}
							workflow={index}
							active={active}
							jump={jump}
						/>
					)}
				</section>
			</div>
		</>
	);
}
