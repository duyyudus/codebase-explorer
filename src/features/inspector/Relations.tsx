import { ArrowDownLeft, ArrowUpRight, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { Site } from "../../graph/dependencies";
import { openSource, reveal } from "../../state/session";
export function Relations({
	group,
	inward,
}: {
	group: Map<string, Site[]>;
	inward: boolean;
}) {
	const [query, filter] = useState("");
	const [limit, more] = useState(30);
	const count = [...group.values()].reduce(
		(sum, sites) => sum + sites.length,
		0,
	);
	const needle = query.trim().toLowerCase();
	const entries = [...group]
		.map(
			([path, sites]) =>
				[
					path,
					needle
						? sites.filter((site) =>
								(inward ? site.from : site.to).toLowerCase().includes(needle),
							)
						: sites,
				] as const,
		)
		.filter(([, sites]) => sites.length);
	return (
		<section>
			<h3>
				{inward ? (
					<ArrowDownLeft color="var(--in)" />
				) : (
					<ArrowUpRight color="var(--out)" />
				)}
				{inward ? "Imported by" : "Imports"} <small>{count}</small>
			</h3>
			{!group.size && <p>None</p>}
			{count > 12 && (
				<input
					className="groupSearch"
					type="search"
					placeholder="Filter relationships…"
					aria-label={inward ? "Filter importers" : "Filter imports"}
					value={query}
					onChange={(e) => {
						filter(e.target.value);
						more(30);
					}}
				/>
			)}
			{group.size > 0 && !entries.length && <p>No matches</p>}
			{entries.slice(0, limit).map(([key, list]) => (
				<div key={key} className="relation">
					<details>
						<summary title="Show import sites">
							{key}
							<small>{list.length}</small>
						</summary>
						{list.map((s) => (
							<button
								type="button"
								className="jump"
								onClick={() => openSource(s.from, s.line, s.column)}
								key={JSON.stringify([s.from, s.line, s.column, s.to])}
							>
								{s.from}:{s.line} → {s.to}
								{s.inferred && " (inferred by path)"}
								{s.text && <pre>{s.text}</pre>}
							</button>
						))}
					</details>
					<button
						type="button"
						aria-label={`Reveal ${key}`}
						title="Reveal on map"
						onClick={() => reveal(key)}
					>
						<ChevronRight size={16} />
					</button>
				</div>
			))}
			{entries.length > limit && (
				<button type="button" onClick={() => more(limit + 30)}>
					Show more ({entries.length - limit} hidden)
				</button>
			)}
		</section>
	);
}
