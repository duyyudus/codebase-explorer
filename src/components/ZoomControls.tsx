import { useReactFlow, useViewport } from "@xyflow/react";
import { Maximize, Minus, Plus } from "lucide-react";
import { fitOptions } from "../state/session";
export function Zoom() {
	const flow = useReactFlow(),
		{ zoom } = useViewport();
	return (
		<div className="zoom">
			<button type="button" title="Zoom out" onClick={() => flow.zoomOut()}>
				<Minus />
			</button>
			{Math.round(zoom * 100)}%
			<button type="button" title="Zoom in" onClick={() => flow.zoomIn()}>
				<Plus />
			</button>
			<button
				type="button"
				title="Fit map"
				onClick={() => flow.fitView(fitOptions)}
			>
				<Maximize />
			</button>
		</div>
	);
}
