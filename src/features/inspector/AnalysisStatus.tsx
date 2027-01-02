import { AiError } from "../../components/AiError";
import {
	budgets,
	type Explanation,
	type Understanding,
} from "../../intelligence";
import { openSource } from "../../state/actions";
import { useJob } from "./analysisJob";
export function AnalysisStatus() {
	const { job, running, pause, dismiss, start } = useJob();
	if (!job) return null;
	const next =
		job.mode === "standard"
			? "deep"
			: job.mode === "deep"
				? "comprehensive"
				: undefined;
	const count = job.message.match(/(\d+)\/(\d+) ·/);
	return (
		<section className="explain">
			<strong>
				{job.mode.toUpperCase()} · {job.path || "Repository"}
			</strong>
			<small> · {job.model}</small>
			<code>{job.endpoint}</code>
			{running && (
				<>
					<div role="status">
						{job.paused ? "Paused between requests · " : ""}
						{job.message}
					</div>
					{count && (
						<>
							<progress
								aria-label="Analysis steps"
								max={Number(count[2])}
								value={Number(count[1]) - 1}
							/>
							<small> {job.reused} reused</small>
						</>
					)}
					<button type="button" onClick={pause}>
						{job.paused ? "Resume" : "Pause"}
					</button>
				</>
			)}
			{job.error && (
				<>
					<AiError message={job.error} />
					<button type="button" onClick={() => start(job)}>
						Retry with cached steps
					</button>
				</>
			)}
			{job.result && (
				<>
					<details open>
						<summary>Analysis results</summary>
						<Answer result={job.result} />
					</details>
					{next && (
						<button type="button" onClick={() => start({ ...job, mode: next })}>
							Continue with {next} · up to {budgets[next]} requests
						</button>
					)}
					<button type="button" onClick={() => start(job, true)}>
						Regenerate all steps
					</button>
				</>
			)}
			<button type="button" onClick={dismiss}>
				{running ? "Cancel" : "Dismiss analysis"}
			</button>
		</section>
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
export function Answer({ result }: { result: Explanation }) {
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
