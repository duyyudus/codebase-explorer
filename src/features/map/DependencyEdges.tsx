import { ViewportPortal } from "@xyflow/react";
import type { project } from "../../graph/dependencies";
import type { anchors, Card } from "./layout";
import { route } from "./routing";
export function DependencyEdges({
	links,
	sel,
	cards,
	points,
}: {
	links: ReturnType<typeof project>;
	sel: string;
	cards: Card[];
	points: ReturnType<typeof anchors>;
}) {
	return (
		<ViewportPortal>
			<svg className="wires" aria-hidden="true">
				{(["incoming", "outgoing"] as const).map((dir) => {
					const isIn = dir === "incoming",
						color = isIn ? "var(--in)" : "var(--out)";
					return (
						<g key={dir}>
							<defs>
								<marker
									id={dir}
									markerWidth="6"
									markerHeight="6"
									refX="6"
									refY="3"
									orient="auto"
								>
									<path d="M0 0L6 3L0 6Z" fill={color} />
								</marker>
							</defs>
							{[...links[dir].keys()].map((p) => (
								<path
									key={p}
									data-edge={p}
									strokeDasharray={
										links[dir].get(p)?.every((s) => s.inferred)
											? "6 4"
											: undefined
									}
									d={route(cards, points, isIn ? p : sel, isIn ? sel : p, isIn)}
									stroke={color}
									strokeWidth="2"
									fill="none"
									markerEnd={`url(#${dir})`}
								/>
							))}
						</g>
					);
				})}
			</svg>
		</ViewportPortal>
	);
}
