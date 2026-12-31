import { File, Folder, Route } from "lucide-react";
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

export function Architecture({ path }: { path: string }) {
	const [active, set] = useState("");
	return (
		<section className="architecture">
			<div className="tools">
				{path && (
					<>
						<button
							type="button"
							aria-pressed={active === "path"}
							onClick={() => set(active === "path" ? "" : "path")}
						>
							<Route size={14} />
							Trace path
						</button>
						<button
							type="button"
							aria-pressed={active === "impact"}
							onClick={() => set(active === "impact" ? "" : "impact")}
						>
							Impact
						</button>
					</>
				)}
				<button
					type="button"
					aria-pressed={active === "cycles"}
					onClick={() => set(active === "cycles" ? "" : "cycles")}
				>
					Cycles
				</button>
			</div>
			{active === "cycles" && <CyclesPanel path={path} />}
			{active === "impact" && <ImpactPanel path={path} />}
			{active === "path" && <PathSearch path={path} />}
		</section>
	);
}
