import { Network, X } from "lucide-react";
import { useState } from "react";
import type { project } from "../../graph/dependencies";
import { reveal } from "../../state/actions";
import { set } from "../../state/history";
import { useRepository } from "../../state/repository";
import { useView } from "../../state/view";
import { AnalysisPanel } from "./AnalysisPanel";
import { AnalysisStatus } from "./AnalysisStatus";
import { Architecture } from "./Architecture";
import { Coverage } from "./Coverage";
import { ExplanationPanel } from "./ExplanationPanel";
import { Relations } from "./Relations";
export function Inspector({ links }: { links: ReturnType<typeof project> }) {
	const { colors, files, maxImports, repo, rootCounts, roots, sample, sites } =
		useRepository();
	const sel = useView((s) => s.sel);
	const isFile = files.includes(sel);
	const [query, filter] = useState("");
	const groups = roots
		.filter((r) => r.path.toLowerCase().includes(query.toLowerCase()))
		.sort(
			(a, b) => (rootCounts.get(b.path) ?? 0) - (rootCounts.get(a.path) ?? 0),
		);
	const [limit, more] = useState(50);
	return (
		<aside aria-label="Inspector">
			<h3>
				<Network size={16} />
				Inspector{" "}
				<span className="scope">
					{!sel ? "Repository" : isFile ? "File" : "Folder"}
				</span>
				<button
					type="button"
					title="Close inspector"
					onClick={() => set({ panel: false })}
				>
					<X size={16} />
				</button>
			</h3>
			<AnalysisStatus />
			{sel ? (
				<>
					<h2>{sel.split("/").at(-1)}</h2>
					{sel.includes("/") && <code>{sel}</code>}
					{isFile && <Coverage path={sel} />}
					{(!isFile || repo.analysis[sel]?.sourceHash) && (
						<ExplanationPanel key={sel} path={sel} />
					)}
					<Architecture path={sel} />
					{!isFile && <Coverage path={sel} />}
					<AnalysisPanel path={sel} />
					{(!isFile || Object.hasOwn(repo.analysis, sel)) && (
						<Relations group={links.outgoing} inward={false} />
					)}
					<Relations group={links.incoming} inward />
					<button
						type="button"
						className="clear"
						onClick={() => set({ sel: "", highlight: "" })}
					>
						Clear selection <small>Esc</small>
					</button>
				</>
			) : (
				<>
					<h2>{repo.name}</h2>
					<p>
						{sample
							? "Sample repository · Python"
							: files.length
								? "Local repository"
								: "No visible files"}
					</p>

					<div className="metrics">
						{[
							[sample ? "Packages" : "Top-level items", roots.length],
							["Files", files.length],
							["Local links", sites.length],
						].map(([s, n]) => (
							<div key={s}>
								<b>{n.toLocaleString()}</b>
								{s}
							</div>
						))}
					</div>
					<ExplanationPanel key="root-ai" path="" />
					<Architecture path="" />
					<Coverage path="" />
					<AnalysisPanel path="" />
					<section>
						<h3>Outgoing links by top-level item</h3>
						<input
							className="groupSearch"
							type="search"
							aria-label="Filter top-level groups"
							placeholder="Filter top-level groups…"
							value={query}
							onChange={(e) => {
								filter(e.target.value);
								more(50);
							}}
						/>
						{!groups.length && <p>No matches</p>}
						{groups.slice(0, limit).map(({ path: p }) => {
							const n = rootCounts.get(p) ?? 0;
							return (
								<button
									type="button"
									key={p}
									className="bar"
									onClick={() => reveal(p)}
								>
									{p}
									<span>
										<i
											style={{
												width: `${(n * 100) / maxImports}%`,
												background: colors.get(p),
											}}
										/>
									</span>
									{n}
								</button>
							);
						})}
						{groups.length > limit && (
							<button type="button" onClick={() => more(limit + 50)}>
								Show more ({groups.length - limit} hidden)
							</button>
						)}
					</section>
				</>
			)}
		</aside>
	);
}
