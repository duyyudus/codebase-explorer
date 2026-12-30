import { Search } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { searchIndex } from "./search-index";
export function Finder({
	find,
	choose,
	close,
}: {
	find: ReturnType<typeof searchIndex>;
	choose: (path: string, line: number) => void;
	close: () => void;
}) {
	const ref = useRef<HTMLDialogElement>(null);
	const [query, update] = useState("");
	const [active, move] = useState(0);
	const hits = useMemo(() => find(query), [query, find]);
	useLayoutEffect(() => {
		const d = ref.current;
		d?.showModal();
		return () => d?.close();
	}, []);
	useLayoutEffect(() => {
		document
			.getElementById(`hit${active}`)
			?.scrollIntoView({ block: "nearest" });
	}, [active]);
	return (
		<dialog ref={ref} aria-label="Search repository" onCancel={close}>
			<div className="finder">
				<Search size={18} />
				<input
					role="combobox"
					aria-label="Search paths and symbols"
					aria-controls="hits"
					aria-expanded="true"
					aria-activedescendant={hits.length ? `hit${active}` : undefined}
					placeholder="Search paths and symbols…"
					value={query}
					onChange={(e) => {
						update(e.target.value);
						move(0);
					}}
					onKeyDown={(e) => {
						if (e.key === "Enter" && hits[active]) {
							e.preventDefault();
							choose(hits[active].path, hits[active].line);
						}
						if (hits.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
							e.preventDefault();
							move(
								(active + hits.length + (e.key === "ArrowDown" ? 1 : -1)) %
									hits.length,
							);
						}
					}}
				/>
				<button type="button" onClick={close}>
					Esc
				</button>
			</div>
			<div id="hits" role="listbox" aria-label="Results">
				{hits.map(({ path, name, line, kind, column }, i) => (
					<button
						type="button"
						tabIndex={-1}
						className="resultButton"
						role="option"
						aria-selected={i === active}
						id={`hit${i}`}
						key={`${path}:${line}:${column}:${name}`}
						onClick={() => choose(path, line)}
					>
						<small>{kind}</small>
						<b>{name}</b>
						<span className="resultPath">
							{path}
							{line ? ` · L${line}` : ""}
						</span>
					</button>
				))}
				{!hits.length && <p>No matches</p>}
			</div>
			<footer>
				↑ ↓ Navigate　 ↵ Open　{" "}
				{hits.length === 80 ? "Top 80 matches · refine to narrow" : ""}
			</footer>
		</dialog>
	);
}
