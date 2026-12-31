import { ChevronDown, File, Folder, Radar, Repeat2, Route } from "lucide-react";
import { useMemo, useState } from "react";
import { indexLinks, trace } from "../../graph/architecture";
import { useRepository } from "../../state/repository";
import { Chain } from "./Chain";
import { CyclesPanel } from "./Cycles";
import { ImpactPanel } from "./Impact";

function PathSearch({ path }: { path: string }) {
	const { rows, sites } = useRepository();
	const [filter, type] = useState("");
	const [target, choose] = useState("");
	const [reverse, flip] = useState(false);
	const links = useMemo(() => indexLinks(sites), [sites]);
	const options = rows
		.filter(
			(r) =>
				r.path !== path &&
				r.path.toLowerCase().includes(filter.trim().toLowerCase()),
		)
		.sort((a, b) => Number(b.path === filter) - Number(a.path === filter));
	const steps = useMemo(
		() =>
			target
				? trace(links, reverse ? target : path, reverse ? path : target)
				: [],
		[links, target, path, reverse],
	);
	return (
		<>
			<p>
				{reverse
					? "Find a path into this selection."
					: "Follow imports from this selection."}
			</p>
			<input
				type="search"
				className="groupSearch"
				aria-label="Dependency endpoint"
				placeholder="Find file or folder…"
				value={filter}
				onChange={(e) => {
					type(e.target.value);
					choose("");
				}}
				onKeyDown={(e) => {
					if (e.key === "Enter" && options[0]) {
						choose(options[0].path);
						type(options[0].path);
					}
				}}
			/>
			{target ? (
				<>
					<button
						type="button"
						className="direction"
						onClick={() => flip(!reverse)}
					>
						⇄ Reverse direction
					</button>
					{steps.length ? (
						<>
							<p role="status">
								Shortest path · {steps.length}{" "}
								{steps.length === 1 ? "hop" : "hops"}
							</p>
							<Chain steps={steps} />
						</>
					) : (
						<p role="status">No directed path in the indexed graph.</p>
					)}
				</>
			) : (
				<>
					{options.slice(0, 8).map((r) => (
						<button
							type="button"
							className="pick"
							key={r.path}
							onClick={() => {
								choose(r.path);
								type(r.path);
							}}
						>
							{r.count ? <Folder size={13} /> : <File size={13} />}
							{r.path}
						</button>
					))}
					{!options.length && <p>No matching paths</p>}
				</>
			)}
		</>
	);
}

const tools = [
	{
		key: "path",
		label: "Trace path",
		hint: "How are two items connected?",
		Icon: Route,
	},
	{
		key: "impact",
		label: "Impact",
		hint: "What could a change affect?",
		Icon: Radar,
	},
	{
		key: "cycles",
		label: "Cycles",
		hint: "Where do dependencies loop?",
		Icon: Repeat2,
	},
];
export function Architecture({ path }: { path: string }) {
	const [active, set] = useState("");
	return (
		<section className="architecture">
			<h3>Explore dependencies</h3>
			<div className="exploreTools">
				{tools
					.filter((t) => path || t.key === "cycles")
					.map(({ key, label, hint, Icon }) => (
						<div className="toolEntry" key={key}>
							<button
								type="button"
								aria-label={label}
								aria-expanded={active === key}
								aria-description={hint}
								onClick={() => set(active === key ? "" : key)}
							>
								<Icon size={16} />
								<b>{label}</b>
								<span>{hint}</span>
								<ChevronDown size={14} />
							</button>
							{active === key && (
								<div className="toolBody">
									{key === "cycles" ? (
										<CyclesPanel path={path} />
									) : key === "impact" ? (
										<ImpactPanel path={path} />
									) : (
										<PathSearch path={path} />
									)}
								</div>
							)}
						</div>
					))}
			</div>
		</section>
	);
}
