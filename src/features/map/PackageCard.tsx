import { useStore, useViewport } from "@xyflow/react";
import {
	ChevronRight,
	CreditCard,
	FileCode2,
	Folder,
	Globe,
	Layers,
	Package,
	ShoppingCart,
	Workflow,
} from "lucide-react";
import type { CSSProperties } from "react";
import { status } from "../../coverage";
import type { project } from "../../graph/dependencies";
import { select, toggle } from "../../state/actions";
import { camera } from "../../state/history";
import { useRepository } from "../../state/repository";
import { useView } from "../../state/view";
import { detailZoom } from "./columns";
import {
	type Card,
	headerHeight,
	rowBox,
	rowHeight,
	stride,
	width,
} from "./layout";

const icons = new Map(
	Object.entries({
		api: Globe,
		checkout: ShoppingCart,
		payments: CreditCard,
		inventory: Package,
		workers: Workflow,
		shared: Layers,
	}),
);
function OverviewName({ card }: { card: Card }) {
	const { zoom } = useViewport();
	const room = card.w * zoom;
	if (room < 50 || card.h * zoom < 40) return null;
	return (
		<div
			className="overviewName"
			aria-hidden="true"
			style={{ width: room, transform: `scale(${1 / zoom})` }}
		>
			{card.rows[0].path}
		</div>
	);
}
function PackageCard({
	data,
}: {
	data: { cards: Card[]; card: Card; links: ReturnType<typeof project> };
}) {
	const { colors, matches, repo, rows, sample } = useRepository();
	const open = useView((s) => s.open),
		sel = useView((s) => s.sel),
		highlight = useView((s) => s.highlight);
	const { card, links } = data;
	// Keep card geometry and edge anchors stable while scrolling large trees.
	const range = useStore(({ transform: [x, y, z], width: w, height: h }) => {
		if (rows.length < 400 || !w || !h) return "all";
		const left = (-x / z - card.x) / stride,
			top = (-y / z - card.y - headerHeight) / rowHeight;
		if (
			left > card.columns ||
			left + w / z / stride < 0 ||
			top > card.perColumn + 1 ||
			top + h / z / rowHeight < -2
		)
			return "none";
		if (z < detailZoom && card.rows.length > 1) return "overview";
		const first = Math.max(0, Math.floor(left)),
			last = Math.min(card.columns, Math.ceil(left + w / z / stride));
		const start = Math.max(0, Math.floor(top / 5) * 5 - 3),
			end = Math.min(
				card.perColumn,
				Math.ceil((top + h / z / rowHeight) / 5) * 5 + 3,
			);
		return [first, last, start, end].join(":");
	});
	const indices: number[] = [];
	if (range === "all") {
		for (const i of card.rows.keys()) indices.push(i);
	} else if (range === "overview") {
		card.rows.forEach(({ path }, i) => {
			if (
				!i ||
				path === sel ||
				links.incoming.has(path) ||
				links.outgoing.has(path) ||
				(highlight && matches.get(highlight)?.has(path))
			)
				indices.push(i);
		});
	} else if (range !== "none") {
		const [first, last, start, end] = range.split(":").map(Number);
		indices.push(0);
		for (let col = first; col < last; col++)
			for (let row = start; row < end; row++) {
				const i = 1 + col * card.perColumn + row;
				if (i < card.rows.length) indices.push(i);
			}
	}
	const Icon = sample ? (icons.get(card.rows[0].path) ?? Folder) : Folder;
	return (
		<div
			className="card"
			style={
				{
					height: card.h,
					width: card.w,
					"--stride": `${stride}px`,
					"--column": `${width}px`,
					"--tone": colors.get(card.rows[0].path),
				} as CSSProperties
			}
		>
			{range === "overview" &&
				Array.from({ length: card.columns }, (_, col) => {
					const first = 1 + col * card.perColumn;
					const height =
						Math.min(card.perColumn, card.rows.length - first) * rowHeight;
					const path = card.rows[first].path;
					return (
						<button
							key={`overview:${path}`}
							type="button"
							className="overviewColumn nodrag"
							title={card.rows[0].path}
							aria-label={`Zoom into ${card.rows[0].path}, column ${col + 1}`}
							style={{ left: col * stride, top: headerHeight, width, height }}
							onClick={(e) => {
								const rect = e.currentTarget.getBoundingClientRect();
								const ratio = e.detail
									? (e.clientY - rect.top) / rect.height
									: 0;
								camera.setCenter(
									card.x + col * stride + width / 2,
									card.y + headerHeight + height * ratio,
									{ zoom: 1 },
								);
							}}
						/>
					);
				})}
			{indices.map((i) => {
				const { path: p, depth, count } = card.rows[i];
				const box = rowBox(card, i);
				const label = p.split("/").at(-1);
				const incoming = links.incoming.has(p),
					outgoing = links.outgoing.has(p);
				return (
					<div
						key={p}
						className={
							"row nodrag nopan " +
							(highlight && matches.get(highlight)?.has(p)
								? "highlight "
								: "") +
							(!depth ? "top " : "") +
							(sel === p ? "selected" : incoming ? "in" : outgoing ? "out" : "")
						}
						style={{
							top: box.top,
							left: box.left,
							width: box.w,
							height: box.height,
							paddingLeft:
								(count ? 8 : 38) + Math.min(6, Math.max(0, depth - 1)) * 14,
						}}
					>
						{count > 0 && (
							<button
								type="button"
								className="fold"
								aria-expanded={open.has(p)}
								aria-label={(open.has(p) ? "Collapse " : "Expand ") + p}
								onClick={() => toggle(p, data.cards)}
							>
								<ChevronRight size={15} />
							</button>
						)}
						<button
							type="button"
							aria-label={p}
							aria-pressed={sel === p}
							className={!i && card.columns > 1 ? "label wideHeader" : "label"}
							onClick={() => select(p)}
						>
							{!count ? (
								<FileCode2 size={15} />
							) : depth ? (
								<Folder
									className="nestedFolder"
									size={16}
									style={
										{
											"--inheritance": `${Math.max(60, 100 - depth * 8)}%`,
										} as CSSProperties
									}
								/>
							) : (
								<span className="badge">
									<Icon size={18} />
								</span>
							)}
							<span
								className="filename"
								title={count ? p : `${p} · ${status(repo, p)}`}
							>
								{label}
							</span>
							{(incoming || outgoing) && (
								<strong>
									{incoming && outgoing ? "↔" : incoming ? "↙" : "↗"}
								</strong>
							)}
							{count > 0 && <small>{count}</small>}
							{!i &&
								card.columns > 1 &&
								range !== "overview" &&
								Array.from({ length: card.columns - 1 }, (_, n) => {
									const first = card.rows[1 + (n + 1) * card.perColumn].path;
									const folder = first.slice(0, first.lastIndexOf("/"));
									return (
										<span
											key={first}
											className="continuation"
											aria-hidden="true"
											style={{ left: (n + 1) * stride }}
										>
											<span>
												{n + 2}/{card.columns}
											</span>
											<bdi>{folder}</bdi>
										</span>
									);
								})}
							{!count && status(repo, p) !== "Analyzed" && (
								<small className="state" data-state={status(repo, p)}>
									{status(repo, p)}
								</small>
							)}
						</button>
					</div>
				);
			})}
			{range === "overview" && <OverviewName card={card} />}
		</div>
	);
}
export const types = { groupCard: PackageCard };
