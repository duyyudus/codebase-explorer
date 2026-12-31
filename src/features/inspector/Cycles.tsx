import { useMemo, useState } from "react";
import { within } from "../../graph/architecture";
import { cycles, topLevel } from "../../graph/cycles";
import { useRepository } from "../../state/repository";
import { Chain } from "./Chain";

export function CyclesPanel({ path }: { path: string }) {
	const { sites } = useRepository();
	const [packages, toggle] = useState(false);
	const [all, showAll] = useState(false);
	const [member, choose] = useState("");
	const [filter, search] = useState("");
	const [limit, more] = useState(20);
	const graph = useMemo(() => cycles(sites, packages), [sites, packages]);
	const focus = packages ? topLevel(path) : path;
	const relevant = (file: string) => !focus || within(file, focus);
	const groups = graph.groups.filter(
		(group) =>
			(all || group.some(relevant)) &&
			group.some((file) => file.toLowerCase().includes(filter.toLowerCase())),
	);
	const group = groups.find((g) => g.includes(member)) ?? groups[0];
	const selected = group?.includes(member)
		? member
		: (group?.find(relevant) ?? group?.[0]);
	const steps = useMemo(
		() => (selected ? graph.loop(selected) : []),
		[graph, selected],
	);
	return (
		<>
			<div className="tools">
				{["Files", "Packages"].map((label, i) => (
					<button
						type="button"
						key={label}
						aria-pressed={packages === !!i}
						onClick={() => {
							toggle(!!i);
							choose("");
							search("");
							more(20);
						}}
					>
						{label}
					</button>
				))}
			</div>
			<p>
				{packages
					? "Top-level groups can form a loop through different files."
					: "Each group contains mutually reachable files."}
			</p>
			{path && (
				<label className="allCycles">
					<input
						type="checkbox"
						checked={all}
						onChange={(e) => {
							showAll(e.target.checked);
							choose("");
						}}
					/>
					Show repository-wide cycles
				</label>
			)}
			{(graph.groups.length > 1 || filter) && (
				<input
					type="search"
					className="groupSearch"
					placeholder="Filter groups by path…"
					aria-label="Filter cyclic groups"
					value={filter}
					onChange={(e) => {
						search(e.target.value);
						choose("");
						more(20);
					}}
				/>
			)}
			<p role="status">
				{groups.length
					? `${groups.length} cyclic group${groups.length === 1 ? "" : "s"} · ${groups.reduce((sum, g) => sum + g.length, 0)} members`
					: "No matching cycles"}
			</p>
			{groups.slice(0, limit).map((g) => (
				<button
					type="button"
					className="pick cycleGroup"
					key={g[0]}
					aria-pressed={group === g}
					onClick={() =>
						choose(
							g.find(
								(f) => filter && f.toLowerCase().includes(filter.toLowerCase()),
							) ??
								g.find(relevant) ??
								g[0],
						)
					}
				>
					<b>{g.length}</b>
					{g[0]}
				</button>
			))}
			{groups.length > limit && (
				<button type="button" onClick={() => more(limit + 20)}>
					Show more groups
				</button>
			)}
			{selected && group && (
				<>
					<label>
						Show a loop through
						<select
							className="groupSearch"
							value={selected}
							onChange={(e) => choose(e.target.value)}
						>
							{group.map((file) => (
								<option key={file}>{file}</option>
							))}
						</select>
					</label>
					<p>
						Shortest loop · {steps.length} {steps.length === 1 ? "hop" : "hops"}
					</p>
					<div className="loop">
						<Chain steps={steps} />
					</div>
				</>
			)}
		</>
	);
}
