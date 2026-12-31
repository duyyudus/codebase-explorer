import { useMemo, useState } from "react";
import { reveal } from "../../state/actions";
import { useRepository } from "../../state/repository";
import { definitions } from "../../symbols";
import { highlight } from "./highlight";
import { References } from "./References";

export function useSymbols(path: string) {
	const { repo } = useRepository();
	const names = useMemo(() => definitions(repo, path), [repo, path]);
	const [selected, select] = useState("");
	const [refs, show] = useState(false);
	const matches = names.get(selected);
	function render(value: string, code: string) {
		if (value.length > 16000) return value;
		const pieces = [];
		let pos = 0;
		for (const m of highlight(code, path)) {
			const name = m.text;
			if (m.kind !== "identifier") {
				pieces.push(
					value.slice(pos, m.index),
					<i key={m.index} className={m.kind}>
						{value.slice(m.index, m.index + name.length)}
					</i>,
				);
				pos = m.index + name.length;
				continue;
			}
			if (!names.has(name)) continue;
			pieces.push(
				value.slice(pos, m.index),
				<button
					type="button"
					key={m.index}
					className="symbol"
					title={`Go to definition of ${name}`}
					onClick={() => {
						show(false);
						select(name);
					}}
				>
					{name}
				</button>,
			);
			pos = m.index + name.length;
		}
		return [...pieces, value.slice(pos)];
	}
	const panel = matches && (
		<section className="symbols" aria-label="Symbol navigation">
			<div>
				<strong>{selected}</strong> · {matches.length} matching{" "}
				{matches.length === 1 ? "definition" : "definitions"}
				<button type="button" onClick={() => show(!refs)}>
					{refs ? "Definitions" : "Find references"}
				</button>
				<button type="button" onClick={() => select("")}>
					Dismiss
				</button>
			</div>
			{refs ? (
				<References
					key={selected}
					name={selected}
					path={path}
					close={() => select("")}
				/>
			) : (
				matches.map(({ path, line, kind, column }) => (
					<button
						type="button"
						key={`${path}:${line}:${column}`}
						onClick={() => {
							select("");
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
