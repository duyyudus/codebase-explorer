import { ArrowDown } from "lucide-react";
import type { Step } from "../../graph/architecture";
import { openSource, reveal } from "../../state/actions";
export function Chain({ steps }: { steps: Step[] }) {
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
						onClick={() =>
							openSource(s.original?.from ?? s.from, s.line, s.column)
						}
					>
						<ArrowDown size={14} />
						{s.inferred ? "Inferred" : "Import"} · {s.original?.from} L{s.line}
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
