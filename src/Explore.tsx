import { Maximize, Minimize, Search, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Row } from "./graph";
import type { Snapshot } from "./index-model";

export type Target = { path: string; line: number; endLine: number };
export function searchIndex(rows: Row[], repo: Snapshot) {
	const entries = rows.flatMap(({ path, count }) => {
		const item = (name: string, kind: string, line: number, column = 0) => ({
			column,
			path,
			name,
			kind,
			line,
			label: name.toLowerCase(),
			key: `${name} ${path}`.toLowerCase(),
		});
		return [
			item(path.split("/").at(-1) ?? path, count ? "folder" : "file", 0),
			...(Object.hasOwn(repo.analysis, path)
				? repo.analysis[path].definitions.map((d) =>
						item(d.name, d.kind, d.line, d.column),
					)
				: []),
		];
	});
	return (query: string) => {
		const terms = query.trim().toLowerCase().replaceAll("\\", "/").split(/\s+/);
		const buckets = [[], [], [], []] as (typeof entries)[];
		for (const entry of entries) {
			if (!terms.every((t) => entry.key.includes(t))) continue;
			const score =
				entry.label === terms[0]
					? 0
					: entry.label.startsWith(terms[0])
						? 1
						: entry.label.includes(terms[0])
							? 2
							: 3;
			if (buckets[score].length < 80) buckets[score].push(entry);
		}
		return buckets.flat().slice(0, 80);
	};
}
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
const height = 22;
function Lines({ text, target }: { text: string; target: Target }) {
	const lines = useMemo(() => text.split(/\r?\n/), [text]);
	const ref = useRef<HTMLDivElement>(null);
	const [start, setStart] = useState(0);
	useLayoutEffect(() => {
		const box = ref.current;
		if (!box) return;
		box.scrollTop = Math.max(
			0,
			(target.line - 1) * height - box.clientHeight / 3,
		);
		setStart(Math.max(0, Math.floor(box.scrollTop / height) - 8));
		box.focus({ preventScroll: true });
	}, [target]);
	return (
		<section
			className="lines"
			ref={ref}
			tabIndex={-1}
			aria-label="Source lines"
			onScroll={(e) =>
				setStart(
					Math.max(0, Math.floor(e.currentTarget.scrollTop / height) - 8),
				)
			}
		>
			<div
				style={{
					height: lines.length * height,
					paddingTop: start * height,
					minWidth: "max-content",
				}}
			>
				{lines
					.slice(start, start + Math.ceil(window.innerHeight / height) + 20)
					.map((value, index) => {
						const n = start + index + 1;
						return (
							<div
								key={n}
								className={
									n >= target.line && n <= target.endLine ? "marked" : ""
								}
							>
								<span>{n}</span>
								{value}
							</div>
						);
					})}
			</div>
		</section>
	);
}
export function Drawer({
	target,
	hash,
	close,
}: {
	target: Target;
	hash: string;
	close: () => void;
}) {
	const [full, expand] = useState(false);
	const [text, show] = useState<string>();
	const [error, fail] = useState("");
	const { path, line, endLine } = target;
	useEffect(() => {
		const ctrl = new AbortController();
		fetch(`/api/source?${new URLSearchParams({ path, hash })}`, {
			headers: { "x-explorer": "source" },
			signal: ctrl.signal,
		})
			.then(async (r) => {
				if (!r.ok) throw Error();
				const data = await r.json();
				if (!ctrl.signal.aborted) show(data.source);
			})
			.catch(() => {
				if (!ctrl.signal.aborted)
					fail(
						"Source changed or unavailable. Refresh the index to try again.",
					);
			});
		return () => ctrl.abort();
	}, [path, hash]);
	return (
		<div className={`drawer${full ? " full" : ""}`}>
			<div className="sourcebar">
				<b title={path}>{path}</b>
				<small>
					L{line}
					{endLine > line ? `–${endLine}` : ""}
				</small>
				<button
					type="button"
					title={full ? "Restore source" : "Expand source"}
					onClick={() => expand(!full)}
				>
					{full ? <Minimize size={16} /> : <Maximize size={16} />}
				</button>
				<button type="button" title="Close source" onClick={close}>
					<X size={17} />
				</button>
			</div>
			{text === undefined ? (
				<p>{error || "Loading source…"}</p>
			) : (
				<Lines text={text} target={target} />
			)}
		</div>
	);
}
