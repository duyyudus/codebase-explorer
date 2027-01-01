import { ArrowUpRight, BookOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { workspaceHeaders } from "../../api/repository";
import type { Guide, Location } from "../../guide";
import { reveal } from "../../state/actions";
import { set } from "../../state/history";
import { useRepository } from "../../state/repository";
import { useJob } from "../inspector/analysisJob";
import { ComponentMap } from "./ComponentMap";
import "./guide.css";
export function GuideView({ code }: { code: () => void }) {
	const { repo } = useRepository();
	const { summary, running } = useJob();
	const [guide, show] = useState<Guide>();
	const [error, fail] = useState(false);
	const [retry, attempt] = useState(0);
	const [filter, search] = useState("");
	// biome-ignore lint/correctness/useExhaustiveDependencies: retry and snapshot changes invalidate this local request.
	useEffect(() => {
		const controller = new AbortController();
		show(undefined);
		fail(false);
		fetch("/api/guide", {
			headers: { ...workspaceHeaders(), "x-explorer": "guide" },
			signal: controller.signal,
		})
			.then((r) => {
				if (!r.ok) throw Error();
				return r.json();
			})
			.then((data) => {
				if (!controller.signal.aborted) show(data);
			})
			.catch(() => {
				if (!controller.signal.aborted) fail(true);
			});
		return () => controller.abort();
	}, [repo, retry]);
	const jump = (s: Location) => {
		code();
		reveal(s.path, s.line);
	};
	const entries =
		guide?.entries.filter((e) =>
			`${e.path} ${e.label}`.toLowerCase().includes(filter.toLowerCase()),
		) ?? [];
	return (
		<article aria-label="Architecture guide" className="guide">
			<div className="guideBody">
				<div className="guideIntro">
					<div className="guideCaption">
						<BookOpen size={15} />
						Repository guide
					</div>
					<h1>{repo.name}</h1>
					{guide?.purpose && (
						<>
							<p>{guide.purpose.text}</p>
							<span>
								{guide.purpose.path} · L{guide.purpose.line}
							</span>
						</>
					)}
					{summary && (
						<>
							<h3>
								Model interpretation <small>{summary.model}</small>
							</h3>
							<p>{summary.summary}</p>
							<span>
								Based on sampled code. Verify details against the linked lines.
							</span>
							<div className="guideRefs">
								{summary.citations.map((s) => (
									<button
										type="button"
										key={s.path + s.line}
										onClick={() => jump(s)}
									>
										{s.path} · L{s.line}
									</button>
								))}
							</div>
						</>
					)}
					{!summary && (
						<button
							className="guideAction"
							type="button"
							onClick={() => {
								code();
								set({ sel: "", panel: true, highlight: "" });
							}}
						>
							{running
								? "View analysis progress"
								: "Open inspector to explain with AI"}{" "}
							<ArrowUpRight size={15} />
						</button>
					)}
				</div>
				{error ? (
					<button type="button" onClick={() => attempt(retry + 1)}>
						Could not load architecture. Retry
					</button>
				) : !guide ? (
					<p role="status">Finding entry points and interfaces…</p>
				) : (
					<>
						<div className="guidePair">
							<section>
								<h2>Suggested reading order</h2>
								{guide.reading.map((s, i) => (
									<button
										key={s.path}
										type="button"
										className="guideLink"
										onClick={() => jump(s)}
									>
										<b>{i + 1}</b>
										<span>
											{s.label}
											<code>
												{s.path} · L{s.line}
											</code>
										</span>
										<ArrowUpRight size={15} />
									</button>
								))}
								{!guide.reading.length && (
									<p>No matching definitions in the index.</p>
								)}
							</section>
							<section>
								<h2>
									Entry points <small>{guide.entries.length}</small>
								</h2>
								<input
									type="search"
									aria-label="Filter entry points"
									placeholder="Filter by target or file…"
									value={filter}
									onChange={(e) => search(e.target.value)}
								/>
								<div className="entryList">
									{entries.map((s) => (
										<button
											className="guideLink"
											type="button"
											key={s.path}
											onClick={() => jump(s)}
										>
											<span>
												{s.label}
												<code>
													{s.path} · L{s.line}
												</code>
											</span>
											<ArrowUpRight size={15} />
										</button>
									))}
									{!entries.length && (
										<p>
											{filter
												? "No matching entry points."
												: "No recognized entry or build target."}
										</p>
									)}
								</div>
							</section>
						</div>
						<ComponentMap guide={guide} jump={jump} />
					</>
				)}
			</div>
		</article>
	);
}
