import { ArrowDown } from "lucide-react";
import type { Site } from "../../graph/dependencies";
import { openSource, reveal } from "../../state/actions";
export function Chain({ steps }: { steps: Site[] }) {
	return (
		<ol className="chain">
			{steps.map((s) => (
				<li key={s.from}>
					<button
						type="button"
						className="endpoint"
						onClick={() => reveal(s.from)}
					>
						{s.from}
					</button>
					<button
						type="button"
						className="evidence"
						title={s.text}
						onClick={() => openSource(s.from, s.line, s.column)}
					>
						<ArrowDown size={14} />
						{s.inferred ? "Inferred" : "Import"} · L{s.line}
					</button>
				</li>
			))}
			{steps.length > 0 && (
				<li>
					<button
						type="button"
						className="endpoint"
						onClick={() => reveal(steps[steps.length - 1].to)}
					>
						{steps[steps.length - 1].to}
					</button>
				</li>
			)}
		</ol>
	);
}
