import { ArrowDownRight, FileCode2 } from "lucide-react";
import type { Flow, Origin, Step } from "../../flow";
import { componentName } from "../../guide";
import { reveal } from "../../state/actions";
import { StepExplanation } from "./StepExplanation";
export function StepDetails({
	step: s,
	flow,
	index,
	follow,
	active,
	code,
}: {
	step: Step;
	flow: Flow;
	index: number;
	follow: (o: Origin) => void;
	active: boolean;
	code: () => void;
}) {
	const t = s.link?.target;
	const symbol = t?.symbol;
	function jump(path: string, line: number) {
		code();
		reveal(path, line);
	}
	const path = flow.origin.path;
	return (
		<section className="stepDetails">
			<div className="guideCaption">
				Step {index + 1} · {s.kind}
			</div>
			<h2>{s.name}</h2>
			<p>
				{componentName(flow.origin.path)} / {flow.owner}
			</p>
			<pre>{s.source}</pre>
			<div className="flowSources">
				<button type="button" onClick={() => jump(path, flow.line)}>
					<FileCode2 size={14} />
					Owner · L{flow.line}
				</button>
				<button type="button" onClick={() => jump(path, s.line)}>
					Step source · L{s.line}
				</button>
			</div>
			{t && symbol !== undefined && (
				<button
					className="guideAction"
					type="button"
					onClick={() => follow({ path: t.path, symbol })}
				>
					<ArrowDownRight size={16} />
					Follow {t.name} · {s.link?.confidence}
				</button>
			)}
			<dl>
				<dt>Input expression</dt>
				<dd>{s.input || "No explicit input"}</dd>
				<dt>Output or use</dt>
				<dd>{s.output || "No explicit assignment"}</dd>
			</dl>
			{s.guards.length > 0 && (
				<>
					<h3>Enclosing control</h3>
					{s.guards.map((g) => (
						<button
							className="guardLink"
							key={g.line + g.text}
							type="button"
							onClick={() => jump(path, g.line)}
						>
							<code>
								L{g.line} · {g.text}
							</code>
						</button>
					))}
				</>
			)}
			{s.kind === "Call" && (
				<div className="flowDestination">
					<h3>
						Call target <small>{s.link?.confidence ?? "Unresolved"}</small>
					</h3>
					{t && (
						<button type="button" onClick={() => jump(t.path, t.line)}>
							<span>
								{t.name}
								<code>
									{t.path} · L{t.line}
								</code>
							</span>
						</button>
					)}
					<p>
						{s.link?.reason ??
							"No unique indexed destination. This may be an external or dynamic call."}
					</p>
				</div>
			)}

			<StepExplanation flow={flow} active={active} index={index} jump={jump} />
		</section>
	);
}
