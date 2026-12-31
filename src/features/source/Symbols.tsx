import { useMemo, useState } from "react";
import { reveal } from "../../state/actions";
import { useRepository } from "../../state/repository";
import { definitions, identifier } from "../../symbols";

export function useSymbols(path: string) {
	const { repo } = useRepository();
	const names = useMemo(() => definitions(repo, path), [repo, path]);
	const [selected, select] = useState("");
	const matches = names.get(selected);
	function render(value: string, code: string) {
		const pieces = [];
		let pos = 0;
		for (const m of code.matchAll(identifier)) {
			const name = m[0];
			if (!names.has(name)) continue;
			pieces.push(
				value.slice(pos, m.index),
				<button
					type="button"
					key={m.index}
					className="symbol"
					title={`Go to definition of ${name}`}
					onClick={() => select(name)}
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
				<strong>{selected}</strong> · {matches.length} matching definitions
				<button type="button" onClick={() => select("")}>
					Dismiss
				</button>
			</div>
			{matches.map(({ path, line, kind, column }) => (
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
			))}
		</section>
	);
	return { render, panel };
}
