import { useReactFlow, useStore } from "@xyflow/react";
import { ChevronLeft, ChevronRight, FolderUp } from "lucide-react";
import { useMemo } from "react";
import { center, columnAt, detailZoom, position } from "./columns";
import type { Card } from "./layout";

export function ColumnNavigator({ cards }: { cards: Card[] }) {
	const flow = useReactFlow();
	const wide = useMemo(() => cards.filter((c) => c.columns > 1), [cards]);
	const location = useStore(({ transform: [x, y, z], width, height }) => {
		if (z < detailZoom || !width || !height) return "";
		for (const [i, card] of wide.entries()) {
			const hit = columnAt(card, (width / 2 - x) / z, (height / 2 - y) / z);
			if (hit) return [i, hit.column, hit.row, hit.index].join(":");
		}
		return "";
	});
	if (!location) return null;
	const [i, column, row, index] = location.split(":").map(Number);
	const card = wide[i];
	const current = card.rows[index].path;
	const parent = current.slice(0, current.lastIndexOf("/"));
	function pan(point: { x: number; y: number }) {
		flow.setCenter(point.x, point.y, { zoom: flow.getZoom() });
	}
	function up() {
		const folder = card.rows.findIndex((r) => r.path === parent);
		if (folder >= 0) pan(center(card, folder));
	}
	return (
		<fieldset
			className="columnNavigator"
			aria-label="Package column navigation"
		>
			<button
				type="button"
				className="columnParent"
				title={`Center parent folder ${parent}`}
				aria-label={`Center parent folder ${parent}`}
				onClick={up}
			>
				<FolderUp size={15} />
				<span dir="rtl">
					<bdi>{parent}</bdi>
				</span>
			</button>
			<button
				type="button"
				title="Previous column"
				disabled={column === 0}
				onClick={() => pan(position(card, column - 1, row))}
			>
				<ChevronLeft size={16} />
			</button>
			<button
				type="button"
				title="Go to top of column"
				onClick={() => pan(position(card, column, 0))}
			>
				Column {column + 1} / {card.columns}
			</button>
			<button
				type="button"
				title="Next column"
				disabled={column === card.columns - 1}
				onClick={() => pan(position(card, column + 1, row))}
			>
				<ChevronRight size={16} />
			</button>
		</fieldset>
	);
}
