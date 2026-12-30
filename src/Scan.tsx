import { Boxes, Check, Circle, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import type { ScanProgress } from "./index-model";

const steps = {
	discover: "Discover files",
	analyze: "Analyze source",
	resolve: "Resolve dependencies",
	prepare: "Prepare map",
};
const titles = {
	discover: "Finding files",
	analyze: "Analyzing source files",
	resolve: "Resolving dependencies",
	prepare: "Preparing the map",
};
export function Scan({
	progress: p,
	error,
	retry,
}: {
	progress?: ScanProgress;
	error?: string;
	retry?: () => void;
}) {
	const [now, tick] = useState(Date.now);
	useEffect(() => {
		const timer = setInterval(() => tick(Date.now()), 1000);
		return () => clearInterval(timer);
	}, []);
	const elapsed = Math.max(0, Math.floor((now - (p?.started ?? now)) / 1000));
	const phase = p?.phase ?? "discover";
	const index = Object.keys(steps).indexOf(phase);
	const percent =
		phase === "analyze" && p?.total
			? Math.floor((p.processed / p.total) * 100)
			: undefined;
	return (
		<div className="scan">
			<section>
				<div className="identity">
					<span className="logo">
						<Boxes size={21} />
					</span>
					Codebase Explorer
				</div>
				{error ? (
					<div role="alert">
						<h2>Scan interrupted</h2>
						<p>{error}</p>
						<button type="button" onClick={retry}>
							Retry scan
						</button>
					</div>
				) : (
					<>
						<h2>{p?.name ?? "Opening repository"}</h2>
						<div className="scanLine" role="status">
							<b>{p ? titles[phase] : "Connecting to local index"}</b>
							<strong>{percent !== undefined ? `${percent}%` : ""}</strong>
						</div>
						<progress
							aria-label={titles[phase]}
							value={percent === undefined ? undefined : p?.processed}
							max={p?.total || 1}
						/>
						<div className="scanLine">
							<span>
								{p &&
									(phase === "discover"
										? `${p.found.toLocaleString()} files found`
										: p.processed.toLocaleString() +
											" / " +
											p.total.toLocaleString() +
											" source files processed")}
							</span>
							<time>
								{Math.floor(elapsed / 60)}:
								{String(elapsed % 60).padStart(2, "0")}
							</time>
						</div>
						<code title={p?.path}>{p?.path ?? " "}</code>
						<ol>
							{Object.values(steps).map((label, i) => {
								const Icon =
									i < index ? Check : i === index ? LoaderCircle : Circle;
								return (
									<li
										key={label}
										aria-current={i === index ? "step" : undefined}
									>
										<Icon size={15} />
										{label}
									</li>
								);
							})}
						</ol>
					</>
				)}
				<button type="button" onClick={() => location.reload()}>
					Back to Welcome
				</button>
			</section>
		</div>
	);
}
