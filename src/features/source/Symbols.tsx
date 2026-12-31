import { useEffect, useState } from "react";
import { workspaceHeaders } from "../../api/repository";
import type { Resolution } from "../../navigation";
import { reveal } from "../../state/actions";
import { useRepository } from "../../state/repository";

import type { SyntaxLines } from "../../syntax";
import { highlight } from "./highlight";
import { References } from "./References";

export function useSymbols(path: string) {
	const { repo } = useRepository();
	const [selected, select] = useState<{
		name: string;
		line: number;
		column: number;
	}>();
	const [refs, show] = useState(false);
	const [answer, set] = useState<Resolution>();
	useEffect(() => {
		if (!selected) return;
		const ctrl = new AbortController();
		const { name, line, column } = selected;
		const hash = repo.analysis[path].sourceHash ?? "";
		set(undefined);
		fetch(
			`/api/definition?${new URLSearchParams({ name, path, hash, line: String(line), column: String(column) })}`,
			{
				headers: { ...workspaceHeaders(), "x-explorer": "definition" },
				signal: ctrl.signal,
			},
		)
			.then(async (r) => {
				if (!r.ok) throw Error();
				const data = await r.json();
				if (!ctrl.signal.aborted) set(data);
			})
			.catch(() => {
				if (!ctrl.signal.aborted)
					set({
						confidence: "Unresolved",
						reason: "Refresh the index and retry",
						matches: [],
					});
			});
		return () => ctrl.abort();
	}, [repo, path, selected]);
	function render(
		line: number,
		value: string,
		code: string,
		syntax?: NonNullable<SyntaxLines[number]>,
	) {
		if (value.length > 16000) return value;
		const pieces = [];
		let pos = 0;
		const tokens = syntax
			? syntax.map(([index, end, kind]) => ({
					index,
					kind,
					text: value.slice(index, end),
				}))
			: highlight(code, path);
		for (const m of tokens) {
			const name = m.text;
			const linked = [
				"identifier",
				"callable",
				"typeName",
				"property",
			].includes(m.kind);
			if (!linked && m.kind !== "identifier") {
				pieces.push(
					value.slice(pos, m.index),
					<i key={m.index} className={m.kind}>
						{value.slice(m.index, m.index + name.length)}
					</i>,
				);
				pos = m.index + name.length;
				continue;
			}
			if (!linked) continue;
			pieces.push(
				value.slice(pos, m.index),
				<button
					type="button"
					key={m.index}
					className={
						m.kind === "identifier" ? "symbol plain" : `symbol ${m.kind}`
					}
					title={`Go to definition of ${name}`}
					onClick={() => {
						show(false);
						set(undefined);
						select({ name, line, column: m.index + 1 });
					}}
				>
					{name}
				</button>,
			);
			pos = m.index + name.length;
		}
		return [...pieces, value.slice(pos)];
	}
	const panel = selected && (
		<section className="symbols" aria-label="Symbol navigation">
			<div>
				<strong>{selected.name}</strong>{" "}
				{answer ? `${answer.confidence} · ${answer.reason}` : "Resolving…"}
				<button type="button" onClick={() => show(!refs)}>
					{refs ? "Definitions" : "Find references"}
				</button>
				<button type="button" onClick={() => select(undefined)}>
					Dismiss
				</button>
			</div>
			{refs ? (
				<References {...selected} path={path} close={() => select(undefined)} />
			) : (
				answer?.matches.map(({ path, line, kind, column }) => (
					<button
						type="button"
						key={`${path}:${line}:${column}`}
						onClick={() => {
							select(undefined);
							reveal(path, line);
						}}
					>
						{kind} · {path}:{line}
					</button>
				))
			)}
		</section>
	);
	return { render, panel };
}
