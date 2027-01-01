import { ArrowRight, Layers } from "lucide-react";
import { useState } from "react";
import {
	componentName,
	type Guide,
	type Interaction,
	type Location,
} from "../../guide";
import { useView } from "../../state/view";
import { useJob } from "../inspector/analysisJob";
import "./components.css";

const weight = (e: Interaction) =>
	e.resolved * 4 + e.probable * 2 + e.imports + e.inferred;
const display = (name: string) => (name === "." ? "Root files" : name);
export function ComponentMap({
	guide,
	initial,
	workflow,
	jump,
}: {
	guide: Guide;
	initial: string;
	workflow: (index: number) => void;
	jump: (s: Location) => void;
}) {
	const sel = useView((s) => s.sel);
	const { summary } = useJob();
	const [selected, choose] = useState(
		initial ||
			(sel
				? (guide.components.find((c) => c.name === sel)?.name ??
					guide.roles?.[sel] ??
					componentName(sel))
				: ""),
	);
	const [query, search] = useState("");
	const [connection, inspect] = useState<Interaction>();
	const group = (path: string) => guide.roles?.[path] ?? componentName(path);
	const current =
		guide.components.find((c) => c.name === selected) ??
		guide.components.find(
			(c) => c.name === group(guide.reading[0]?.path ?? ""),
		) ??
		guide.components[0];
	if (!current) return null;
	const name = current.name;
	const crossings =
		guide.boundaries?.filter(
			(b) =>
				group(b.client.path) === name ||
				b.handlers.some((h) => group(h.path) === name),
		) ?? [];
	const members = Object.keys(guide.roles ?? {}).filter(
		(p) => group(p) === name,
	);
	const relatedFlows = [
		...new Set([
			...(guide.recommendations ?? []).map((p) => guide.workflows?.[p.index]),
			...(guide.workflows ?? []),
		]),
	].filter(
		(w): w is NonNullable<typeof w> =>
			!!w && w.steps.some((s) => group(s.path) === name),
	);
	const inferred = summary?.packages.find((p) => p.name === name);
	const related = guide.links
		.filter((e) => e.from === name || e.to === name)
		.sort((a, b) => weight(b) - weight(a));
	const edge =
		connection && related.includes(connection) ? connection : related[0];
	const incoming = related.filter((e) => e.to === name);
	const outgoing = related.filter((e) => e.from === name);
	const other = (e: Interaction) => (e.from === name ? e.to : e.from);
	function select(n: string) {
		choose(n);
		inspect(undefined);
	}
	function lane(title: string, items: Interaction[]) {
		return (
			<div className="lane">
				<b>
					{title} · {items.length}
				</b>
				<div>
					{items.map((e) => (
						<button
							type="button"
							key={other(e)}
							aria-pressed={edge === e}
							onClick={() => inspect(e)}
						>
							<span>
								{display(other(e))}
								<code>
									{e.resolved + e.probable} calls · {e.imports + e.inferred}{" "}
									imports/includes
								</code>
							</span>
							<ArrowRight size={14} />
						</button>
					))}
					{!items.length && <p>No indexed links</p>}
				</div>
			</div>
		);
	}
	return (
		<section className="componentMap">
			<h2>
				Component map <small>{guide.components.length} groups</small>
			</h2>
			<p>
				Roles are inferred from interfaces and source patterns. Other groups use
				folders. Select a connection to inspect its evidence.
			</p>
			<div className="mapGrid">
				<div className="groupList">
					<input
						type="search"
						aria-label="Filter components"
						placeholder="Find a component…"
						value={query}
						onChange={(e) => search(e.target.value)}
					/>
					<div>
						{guide.components
							.filter((g) =>
								display(g.name).toLowerCase().includes(query.toLowerCase()),
							)
							.map((g) => (
								<button
									type="button"
									key={g.name}
									onClick={() => select(g.name)}
									aria-pressed={g.name === name}
								>
									<span>{display(g.name)}</span>
									<small>{g.files}</small>
								</button>
							))}
					</div>
				</div>
				<div className="componentFocus">
					<div className="neighbors">
						{lane("Used by", incoming)}
						<div className="componentNode">
							<Layers size={20} />
							<strong>{display(name)}</strong>
							<span>
								{current.files} {current.files === 1 ? "file" : "files"} ·{" "}
								{current.interfaces} API candidates
							</span>
							<button type="button" onClick={() => jump(current.example)}>
								{current.example.label} ↗
							</button>
						</div>
						{lane("Depends on", outgoing)}
					</div>
					{relatedFlows.length > 0 && (
						<>
							<h3>Related workflows</h3>
							<div className="guideRefs">
								{relatedFlows.slice(0, 5).map((w) => (
									<button
										type="button"
										key={w.entry.path + w.entry.line + w.title}
										onClick={() => workflow(guide.workflows?.indexOf(w) ?? -1)}
									>
										{w.title} →
									</button>
								))}
								{relatedFlows.length > 5 && (
									<button type="button" onClick={() => workflow(-1)}>
										All workflows →
									</button>
								)}
							</div>
						</>
					)}
					{members.length > 0 && (
						<details className="apiList">
							<summary>Inferred role · {members.length} source files</summary>
							{members.map((path) => (
								<button
									key={path}
									type="button"
									className="guideLink"
									onClick={() => jump({ path, line: 1, label: name })}
								>
									{path}
								</button>
							))}
						</details>
					)}
					{crossings.length > 0 && (
						<details className="apiList">
							<summary>Inferred HTTP connections · {crossings.length}</summary>
							{crossings.map(({ client, handlers, sse }) => (
								<div className="connection" key={client.path + client.line}>
									<p>
										{client.label} {sse ? " · SSE client" : ""}{" "}
										{handlers.length > 1 ? " · Ambiguous handlers" : ""}
									</p>
									{[client, ...handlers].map((s) => (
										<button
											type="button"
											key={s.path + s.line}
											className="guideLink"
											onClick={() => jump(s)}
										>
											{s === client ? "Client" : "Handler"} · {s.path} · L
											{s.line}
										</button>
									))}
								</div>
							))}
						</details>
					)}
					{inferred ? (
						<>
							<h3>
								Sampled responsibility <small>{summary?.model}</small>
							</h3>
							<p>{inferred.summary}</p>
							<div className="guideRefs">
								{inferred.citations.map((c) => (
									<button
										key={`${c.path}:${c.line}`}
										type="button"
										onClick={() => jump(c)}
									>
										{c.path} · L{c.line}
									</button>
								))}
							</div>
						</>
					) : (
						<p>
							{current.example.label === "Entry point"
								? "Contains an entry point. "
								: ""}
							{incoming.length ? `Used by ${incoming.length} groups. ` : ""}
							{current.api.length
								? `Interface candidates include ${current.api
										.slice(0, 3)
										.map((a) => a.label)
										.join(", ")}.`
								: "No public interface identified."}
						</p>
					)}
					{current.api.length > 0 && (
						<details className="apiList">
							<summary>
								Public interface candidates · {current.api.length} shown
							</summary>
							{current.api.map((a) => (
								<button
									type="button"
									className="guideLink"
									key={`${a.path}:${a.line}:${a.label}`}
									onClick={() => jump(a)}
								>
									<span>
										{a.label} · {a.reason}
										<code>
											{a.path} · L{a.line}
										</code>
									</span>
								</button>
							))}
						</details>
					)}
					{edge && (
						<div className="connection">
							<h3>
								{display(edge.from)} → {display(edge.to)}
							</h3>
							<p>
								{edge.resolved} resolved calls · {edge.probable} probable ·{" "}
								{edge.imports} direct imports or includes · {edge.inferred}{" "}
								inferred links
							</p>
							{edge.examples.map((e) => (
								<div
									className="connectionRow"
									key={`${e.kind + e.destination.path}:${e.destination.line}${e.destination.label}`}
								>
									<small>{e.kind}</small>
									<button type="button" onClick={() => jump(e.source)}>
										<span>
											{e.source.label}
											<code>
												{e.source.path} · L{e.source.line}
											</code>
										</span>
									</button>
									<ArrowRight size={14} />
									<button type="button" onClick={() => jump(e.destination)}>
										<span>
											{e.destination.label}
											<code>
												{e.destination.path} · L{e.destination.line}
											</code>
										</span>
									</button>
								</div>
							))}
							<button
								className="guideAction"
								type="button"
								onClick={() => select(other(edge))}
							>
								Explore {display(other(edge))} <ArrowRight size={14} />
							</button>
						</div>
					)}
				</div>
			</div>
		</section>
	);
}
