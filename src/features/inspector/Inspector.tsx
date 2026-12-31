import { MousePointer2, Network, X } from "lucide-react";
import { useState } from "react";
import type { project } from "../../graph/dependencies";
import { reveal } from "../../state/actions";
import { set } from "../../state/history";
import { useRepository } from "../../state/repository";
import { useView } from "../../state/view";
import { AnalysisPanel } from "./AnalysisPanel";
import { Architecture } from "./Architecture";
import { Relations } from "./Relations";
export function Inspector({ links }: { links: ReturnType<typeof project> }) {
	const { colors, files, maxImports, repo, rootCounts, roots, sample, sites } =
		useRepository();
	const { sel } = useView();
	const [query, filter] = useState("");
	const groups = roots.filter((r) =>
		r.path.toLowerCase().includes(query.toLowerCase()),
	);
	const [limit, more] = useState(50);
	return (
		<aside>
			<h3>
				<Network size={16} />
				Inspector
				<button
					type="button"
					title="Close inspector"
					onClick={() => set({ panel: false })}
				>
					<X size={16} />
				</button>
			</h3>
			{sel ? (
				<>
					<h2>{sel.split("/").at(-1)}</h2>
					<code>{sel}</code>
					<Architecture path={sel} />
					<AnalysisPanel key={sel} path={sel} />
					{(!files.includes(sel) || Object.hasOwn(repo.analysis, sel)) && (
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
					<Architecture path="" />
					<AnalysisPanel path="" />
					<div className="metrics">
						{[
							[sample ? "Packages" : "Top level", roots.length],
							["Files", files.length],
							["Imports", sites.length],
						].map(([s, n]) => (
							<div key={s}>
								<b>{n}</b>
								{s}
							</div>
						))}
					</div>
					<section>
						<h3>Outgoing imports</h3>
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
					<div className="hint">
						<MousePointer2 size={17} />
						Select a file or folder to trace its imports. Use the chevrons to
						expand folders.
					</div>
				</>
			)}
		</aside>
	);
}
