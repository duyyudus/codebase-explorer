import { Background, ReactFlow, useReactFlow, useStore } from "@xyflow/react";
import { ArrowDownLeft, ArrowUpRight, Network } from "lucide-react";
import { useLayoutEffect, useMemo } from "react";
import { Zoom } from "../../components/ZoomControls";
import { neighborhood, type project } from "../../graph/dependencies";
import { change, closeSource, takeReveal } from "../../state/actions";
import { set } from "../../state/history";
import { useRepository } from "../../state/repository";
import { fitOptions, useView } from "../../state/view";
import { Drawer } from "../source/SourceDrawer";
import { ColumnNavigator } from "./ColumnNavigator";
import { DependencyEdges } from "./DependencyEdges";
import { placeFold } from "./fold";
import { anchors, assignments, layout, width } from "./layout";
import { types } from "./PackageCard";
export function RepositoryMap({
	allLinks,
	mode,
}: {
	allLinks: ReturnType<typeof project>;
	mode: "dark" | "light";
}) {
	const { expanded, presets, repo, rows } = useRepository();
	const { open, basis, fold, sel, source, focus } = useView();
	const flow = useReactFlow();
	const nearby = useMemo(() => neighborhood(allLinks, sel), [allLinks, sel]);
	const scoped = focus ? nearby : null;
	const focusPath = scoped ? sel : "";
	const links = scoped?.links ?? allLinks;
	const viewport =
		useStore((s) => s.width) ||
		Math.max(
			320,
			window.innerWidth -
				(window.innerWidth <= 720
					? 0
					: window.innerWidth <= 1070
						? 310
						: Math.min(460, Math.max(352, window.innerWidth * 0.29))),
		);
	const base = useMemo(
		() => layout(rows, basis, viewport),
		[rows, basis, viewport],
	);
	const cards = useMemo(() => {
		const visibleRows = scoped
			? rows.filter((r) => scoped.paths.has(r.path))
			: rows;
		if (fold && fold.focusPath === focusPath)
			return placeFold(visibleRows, open, fold);
		if (scoped) return layout(visibleRows, open, viewport);
		return open === basis
			? base
			: layout(rows, open, viewport, assignments(base));
	}, [rows, base, basis, open, scoped, viewport, fold, focusPath]);
	const points = useMemo(() => anchors(cards), [cards]);
	useLayoutEffect(() => {
		const pendingReveal = takeReveal();
		if (!pendingReveal) return;
		const p = points.get(pendingReveal);

		if (p) flow.setCenter(p.x + Math.min(p.w, width) / 2, p.mid, { zoom: 1 });
	}, [flow, points]);
	const nodes = useMemo(
		() =>
			cards.map((card) => ({
				id: card.rows[0].path,
				type: "groupCard",
				position: { x: card.x, y: card.y },
				width: card.w,
				height: card.h,
				data: { card, cards, links },
			})),
		[cards, links],
	);
	return (
		<div className="workspace">
			<nav>
				{presets.map((name, i) => {
					if (i === 1 && !rows.some((r) => r.depth === 1 && r.count))
						return null;
					const target = expanded(i);
					return (
						<button
							type="button"
							key={name}
							aria-pressed={
								target.size === open.size &&
								[...target].every((p) => open.has(p))
							}
							onClick={() => {
								change(target, true);
								requestAnimationFrame(() => flow.fitView(fitOptions));
							}}
						>
							{name}
						</button>
					);
				})}
			</nav>
			{sel && (nearby.total > 0 || focus) && (
				<div className="focusBar">
					<button
						type="button"
						aria-pressed={!!focus}
						onClick={() => {
							if (focus) {
								set({ focus: null });
								flow.setViewport(focus);
								return;
							}
							set({ focus: flow.getViewport(), source: null });
							requestAnimationFrame(() => flow.fitView(fitOptions));
						}}
					>
						<Network size={15} />
						{focus ? "Exit focus" : "Focus neighbors"}
					</button>
					<small>
						{focus ? `${nearby.hidden} hidden` : `${nearby.total} neighbors`}
					</small>
				</div>
			)}
			<ReactFlow
				colorMode={mode}
				nodes={nodes}
				nodeTypes={types}
				nodesDraggable={false}
				nodesConnectable={false}
				elementsSelectable={false}
				fitView
				fitViewOptions={fitOptions}
				minZoom={0.03}
				maxZoom={2}
				onPaneClick={() => set({ sel: "", highlight: "" })}
			>
				<Background gap={19} size={1.25} color="var(--dots)" />
				<DependencyEdges
					links={links}
					sel={sel}
					cards={cards}
					points={points}
				/>{" "}
			</ReactFlow>
			<Zoom />
			{!source && <ColumnNavigator cards={cards} />}
			{source && (
				<Drawer
					key={source.path + repo.analysis[source.path].sourceHash}
					target={source}
					hash={repo.analysis[source.path].sourceHash ?? ""}
					close={closeSource}
				/>
			)}
			<div className="legend">
				<ArrowUpRight color="var(--out)" />
				Imports <ArrowDownLeft color="var(--in)" />
				Imported by
			</div>
		</div>
	);
}
