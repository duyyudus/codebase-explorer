import { useMemo, useState } from "react";
import { explanation, impact, indexLinks } from "../../graph/architecture";
import { useRepository } from "../../state/repository";
import { Chain } from "./Chain";
export function ImpactPanel({ path }: { path: string }) {
	const { sites } = useRepository();
	const affected = useMemo(
		() => impact(indexLinks(sites, true), path),
		[sites, path],
	);
	const [filter, setFilter] = useState("");
	const [kind, choose] = useState("All");
	const [limit, more] = useState(25);
	const [group, setGroup] = useState("*");
	const [expanded, show] = useState("");
	if (!affected.size)
		return <p role="status">No indexed dependents outside this selection.</p>;
	const files = [...affected];
	const direct = files.filter(([, d]) => d.distance === 1).length;
	const groups = new Map<string, number>();
	const filtered = files.filter(
		([file, d]) =>
			file.toLowerCase().includes(filter.toLowerCase()) &&
			(kind === "All" || (kind === "Direct") === (d.distance === 1)),
	);
	for (const [file] of filtered) {
		const root = file.includes("/") ? `${file.split("/")[0]}/` : "";
		groups.set(root, (groups.get(root) ?? 0) + 1);
	}
	const results = filtered.filter(
		([file]) =>
			group === "*" || (group ? file.startsWith(group) : !file.includes("/")),
	);
	return (
		<>
			<p role="status">
				{affected.size} potential dependents · {direct} direct ·{" "}
				{affected.size - direct} indirect
			</p>
			<p>
				Includes inferred links. Choose a file to see its shortest path to the
				selection.
			</p>
			<div className="tools">
				{["All", "Direct", "Indirect"].map((k) => (
					<button
						type="button"
						key={k}
						aria-pressed={kind === k}
						onClick={() => {
							choose(k);
							setGroup("*");
							more(25);
						}}
					>
						{k}
					</button>
				))}
			</div>
			<input
				type="search"
				className="groupSearch"
				aria-label="Filter affected files"
				placeholder="Filter affected paths…"
				value={filter}
				onChange={(e) => {
					setFilter(e.target.value);
					setGroup("*");
					more(25);
				}}
			/>
			<select
				className="groupSearch"
				value={group}
				aria-label="Affected top-level group"
				onChange={(e) => {
					setGroup(e.target.value);
					more(25);
				}}
			>
				<option value="*">All groups · {groups.size}</option>
				{[...groups]
					.sort((a, b) => b[1] - a[1])
					.map(([name, n]) => (
						<option key={name} value={name}>
							{name || "Root files"} · {n}
						</option>
					))}
			</select>
			{!results.length && <p>No matching dependents</p>}
			{results.slice(0, limit).map(([file, d]) => (
				<div key={file}>
					<button
						className="pick affected"
						type="button"
						aria-expanded={expanded === file}
						onClick={() => show(expanded === file ? "" : file)}
					>
						<small>
							{d.distance} {d.distance === 1 ? "hop" : "hops"}
						</small>
						{file}
					</button>
					{expanded === file && <Chain steps={explanation(affected, file)} />}
				</div>
			))}
			{results.length > limit && (
				<button type="button" onClick={() => more(limit + 25)}>
					Show more · {results.length - limit} left
				</button>
			)}
		</>
	);
}
