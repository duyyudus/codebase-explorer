import type { Viewport } from "@xyflow/react";
import {
	Background,
	ReactFlow,
	ReactFlowProvider,
	useReactFlow,
	useStore,
	useViewport,
	ViewportPortal,
} from "@xyflow/react";
import { ArrowLeft, ArrowRight, Search } from "lucide-react";
import { coverage, language, status } from "./coverage";
import { Drawer, Finder, searchIndex, type Target } from "./Explore";
import { packageColors } from "./package-colors";
import { Scan } from "./Scan";
import "@xyflow/react/dist/style.css";
import {
	ArrowDownLeft,
	ArrowUpRight,
	Boxes,
	ChevronRight,
	CreditCard,
	FileCode2,
	Folder,
	Globe,
	Layers,
	Maximize,
	Minus,
	Moon,
	MousePointer2,
	Network,
	Package,
	PanelRight,
	Plus,
	ShoppingCart,
	Sun,
	Workflow,
	X,
} from "lucide-react";
import {
	type CSSProperties,
	useEffect,
	useLayoutEffect,
	useMemo,
	useState,
} from "react";
import { createRoot } from "react-dom/client";
import { create } from "zustand";
import {
	ancestors,
	anchors,
	assignments,
	type Card,
	headerHeight,
	layout,
	neighborhood,
	project,
	route,
	rowBox,
	rowHeight,
	type Site,
	stride,
	tree,
	visible,
	width,
} from "./graph";
import { loadRepository } from "./repository";
import "./style.css";

const root = document.getElementById("root");
if (!root) throw Error("Missing application root");
const app = createRoot(root);
document.documentElement.style.colorScheme =
	localStorage.getItem("theme") === "light" ? "light" : "dark";
app.render(<Scan />);
const repo = await loadRepository((progress) =>
	app.render(<Scan progress={progress} />),
).catch((error) => {
	app.render(
		<Scan error={error.message || "Check the local server and retry."} />,
	);
	throw error;
});
const { files, sites, demo: sample } = repo;
document.title = `${repo.name} · Codebase Explorer`;
const rows = tree(files);
const rootCounts = new Map<string, number>();
for (const site of sites) {
	const root = site.from.split("/")[0];
	rootCounts.set(root, (rootCounts.get(root) ?? 0) + 1);
}
const maxImports = Array.from(rootCounts.values()).reduce(
	(a, b) => Math.max(a, b),
	1,
);
const roots = rows.filter((r) => !r.depth);
const icons = new Map(
	Object.entries({
		api: Globe,
		checkout: ShoppingCart,
		payments: CreditCard,
		inventory: Package,
		workers: Workflow,
		shared: Layers,
	}),
);
const colors = packageColors(roots);
const presets = [sample ? "Packages" : "Top level", "Folders", "All files"];
const expanded = (level: number) =>
	new Set(
		rows
			.filter((r) => r.count && (level === 2 || r.depth < level))
			.map((r) => r.path),
	);
const initialOpen = sample
	? new Set([...expanded(1), "checkout/services", "inventory/storage"])
	: expanded(0);
const useView = create(() => ({
	open: initialOpen,
	basis: initialOpen,
	focus: null as Viewport | null,
	source: null as Target | null,
	sel: "",
	panel: true,
	highlight: "",
}));

const find = searchIndex(rows, repo);
type View = ReturnType<typeof useView.getState>;
type Entry = { view: View; camera: Viewport };
let camera: ReturnType<typeof useReactFlow>;
const useHistory = create(() => ({
	back: [] as Entry[],
	forward: [] as Entry[],
}));
function capture() {
	return { view: useView.getState(), camera: camera.getViewport() };
}
function set(change: Partial<View> | ((view: View) => Partial<View>)) {
	const current = capture();
	const patch = typeof change === "function" ? change(current.view) : change;
	if ("sel" in patch) {
		patch.focus = null;
		if (current.view.focus && !patch.sel)
			camera.setViewport(current.view.focus);
	}
	if ("sel" in patch && !("source" in patch)) patch.source = null;
	if (
		!(Object.keys(patch) as (keyof View)[]).some(
			(k) => patch[k] !== current.view[k],
		)
	)
		return;
	if ("sel" in patch || "source" in patch || "focus" in patch)
		useHistory.setState((h) => ({
			back: [...h.back.slice(-79), current],
			forward: [],
		}));
	useView.setState(patch);
}
function travel(dir: "back" | "forward") {
	const h = useHistory.getState(),
		other = dir === "back" ? "forward" : "back";
	const entry = h[dir].at(-1);
	if (!entry) return;
	useHistory.setState({
		[dir]: h[dir].slice(0, -1),
		[other]: [...h[other], capture()],
	});
	useView.setState(entry.view);
	camera.setViewport(entry.camera);
}
function openSource(path: string, line = 1, column?: number) {
	const statement = repo.analysis[path].imports.find(
		(i) => i.line === line && (column === undefined || i.column === column),
	);
	const endLine = statement
		? Math.max(line, statement.endLine - Number(statement.endColumn === 1))
		: line;
	set({ source: { path, line, endLine } });
}
function closeSource() {
	const current = useView.getState();
	const previous = useHistory.getState().back.at(-1)?.view;
	if (
		previous &&
		previous.sel === current.sel &&
		previous.open === current.open &&
		!previous.source
	) {
		travel("back");
		return;
	}
	useView.setState({ source: null });
}

let pendingReveal: string | undefined;
function reveal(file: string, line = 0) {
	const open = new Set([...useView.getState().open, ...ancestors(file)]);
	pendingReveal = file;
	set({
		open,
		sel: file,
		highlight: "",
		panel: true,
		source: line ? { path: file, line, endLine: line } : null,
	});
}

const matches = new Map<string, Set<string>>();
for (const file of files) {
	const key = status(repo, file);
	const paths = matches.get(key) ?? new Set();
	for (const path of [...ancestors(file), file]) paths.add(path);
	matches.set(key, paths);
}
function change(open: Set<string>, repack = false) {
	set((s) => ({
		open,
		basis: repack ? open : s.basis,
		sel: visible(s.sel, open),
	}));
}
function toggle(p: string) {
	const next = new Set(useView.getState().open);
	if (next.has(p)) next.delete(p);
	else next.add(p);
	change(next);
}
function select(p: string) {
	if (useView.getState().focus) {
		reveal(p);
		return;
	}
	set((s) => ({ sel: s.sel === p ? "" : p, panel: true, highlight: "" }));
}
function OverviewName({ card }: { card: Card }) {
	const { zoom } = useViewport();
	const room = card.w * zoom;
	if (room < 50 || card.h * zoom < 40) return null;
	return (
		<div
			className="overviewName"
			aria-hidden="true"
			style={{ width: room, transform: `scale(${1 / zoom})` }}
		>
			{card.rows[0].path}
		</div>
	);
}
function PackageCard({
	data,
}: {
	data: { card: Card; links: ReturnType<typeof project> };
}) {
	const open = useView((s) => s.open),
		sel = useView((s) => s.sel),
		highlight = useView((s) => s.highlight);
	const { card, links } = data;
	// Keep card geometry and edge anchors stable while scrolling large trees.
	const range = useStore(({ transform: [x, y, z], width: w, height: h }) => {
		if (rows.length < 400 || !w || !h) return "all";
		const left = (-x / z - card.x) / stride,
			top = (-y / z - card.y - headerHeight) / rowHeight;
		if (
			left > card.columns ||
			left + w / z / stride < 0 ||
			top > card.perColumn + 1 ||
			top + h / z / rowHeight < -2
		)
			return "none";
		if (z < 0.22 && card.rows.length > 1) return "overview";
		const first = Math.max(0, Math.floor(left)),
			last = Math.min(card.columns, Math.ceil(left + w / z / stride));
		const start = Math.max(0, Math.floor(top / 5) * 5 - 3),
			end = Math.min(
				card.perColumn,
				Math.ceil((top + h / z / rowHeight) / 5) * 5 + 3,
			);
		return [first, last, start, end].join(":");
	});
	const indices: number[] = [];
	if (range === "all") {
		for (const i of card.rows.keys()) indices.push(i);
	} else if (range === "overview") {
		card.rows.forEach(({ path }, i) => {
			if (
				!i ||
				path === sel ||
				links.incoming.has(path) ||
				links.outgoing.has(path) ||
				(highlight && matches.get(highlight)?.has(path))
			)
				indices.push(i);
		});
	} else if (range !== "none") {
		const [first, last, start, end] = range.split(":").map(Number);
		indices.push(0);
		for (let col = first; col < last; col++)
			for (let row = start; row < end; row++) {
				const i = 1 + col * card.perColumn + row;
				if (i < card.rows.length) indices.push(i);
			}
	}
	const Icon = sample ? (icons.get(card.rows[0].path) ?? Folder) : Folder;
	return (
		<div
			className="card"
			style={
				{
					height: card.h,
					width: card.w,
					"--stride": `${stride}px`,
					"--column": `${width}px`,
					"--tone": colors.get(card.rows[0].path),
				} as CSSProperties
			}
		>
			{range === "overview" &&
				Array.from({ length: card.columns }, (_, col) => {
					const first = 1 + col * card.perColumn;
					const height =
						Math.min(card.perColumn, card.rows.length - first) * rowHeight;
					const path = card.rows[first].path;
					return (
						<button
							key={`overview:${path}`}
							type="button"
							className="overviewColumn nodrag"
							title={card.rows[0].path}
							aria-label={`Zoom into ${card.rows[0].path}, column ${col + 1}`}
							style={{ left: col * stride, top: headerHeight, width, height }}
							onClick={(e) => {
								const rect = e.currentTarget.getBoundingClientRect();
								const ratio = e.detail
									? (e.clientY - rect.top) / rect.height
									: 0;
								camera.setCenter(
									card.x + col * stride + width / 2,
									card.y + headerHeight + height * ratio,
									{ zoom: 1 },
								);
							}}
						/>
					);
				})}
			{indices.map((i) => {
				const { path: p, depth, count } = card.rows[i];
				const box = rowBox(card, i);
				const label = p.split("/").at(-1);
				const incoming = links.incoming.has(p),
					outgoing = links.outgoing.has(p);
				return (
					<div
						key={p}
						className={
							"row nodrag nopan " +
							(highlight && matches.get(highlight)?.has(p)
								? "highlight "
								: "") +
							(!depth ? "top " : "") +
							(sel === p ? "selected" : incoming ? "in" : outgoing ? "out" : "")
						}
						style={{
							top: box.top,
							left: box.left,
							width: box.w,
							height: box.height,
							paddingLeft:
								(count ? 8 : 38) + Math.min(6, Math.max(0, depth - 1)) * 14,
						}}
					>
						{count > 0 && (
							<button
								type="button"
								className="fold"
								aria-expanded={open.has(p)}
								aria-label={(open.has(p) ? "Collapse " : "Expand ") + p}
								onClick={() => toggle(p)}
							>
								<ChevronRight size={15} />
							</button>
						)}
						<button
							type="button"
							aria-label={p}
							aria-pressed={sel === p}
							className="label"
							onClick={() => select(p)}
						>
							{!count ? (
								<FileCode2 size={15} />
							) : depth ? (
								<Folder
									className="nestedFolder"
									size={16}
									style={
										{
											"--inheritance": `${Math.max(60, 100 - depth * 8)}%`,
										} as CSSProperties
									}
								/>
							) : (
								<span className="badge">
									<Icon size={18} />
								</span>
							)}
							<span
								className="filename"
								title={count ? p : `${p} · ${status(repo, p)}`}
							>
								{label}
							</span>
							{(incoming || outgoing) && (
								<strong>
									{incoming && outgoing ? "↔" : incoming ? "↙" : "↗"}
								</strong>
							)}
							{count > 0 && <small>{count}</small>}
							{!count && status(repo, p) !== "Analyzed" && (
								<small className="state" data-state={status(repo, p)}>
									{status(repo, p)}
								</small>
							)}
						</button>
					</div>
				);
			})}
			{range === "overview" && <OverviewName card={card} />}
		</div>
	);
}
const types = { groupCard: PackageCard };
function Relations({
	group,
	inward,
}: {
	group: Map<string, Site[]>;
	inward: boolean;
}) {
	const [query, filter] = useState("");
	const [limit, more] = useState(30);
	const count = [...group.values()].reduce(
		(sum, sites) => sum + sites.length,
		0,
	);
	const needle = query.trim().toLowerCase();
	const entries = [...group]
		.map(
			([path, sites]) =>
				[
					path,
					needle
						? sites.filter((site) =>
								(inward ? site.from : site.to).toLowerCase().includes(needle),
							)
						: sites,
				] as const,
		)
		.filter(([, sites]) => sites.length);
	return (
		<section>
			<h3>
				{inward ? (
					<ArrowDownLeft color="var(--in)" />
				) : (
					<ArrowUpRight color="var(--out)" />
				)}
				{inward ? "Imported by" : "Imports"} <small>{count}</small>
			</h3>
			{!group.size && <p>None</p>}
			{count > 12 && (
				<input
					className="groupSearch"
					type="search"
					placeholder="Filter relationships…"
					aria-label={inward ? "Filter importers" : "Filter imports"}
					value={query}
					onChange={(e) => {
						filter(e.target.value);
						more(30);
					}}
				/>
			)}
			{group.size > 0 && !entries.length && <p>No matches</p>}
			{entries.slice(0, limit).map(([key, list]) => (
				<div key={key} className="relation">
					<details>
						<summary title="Show import sites">
							{key}
							<small>{list.length}</small>
						</summary>
						{list.map((s) => (
							<button
								type="button"
								className="jump"
								onClick={() => openSource(s.from, s.line, s.column)}
								key={JSON.stringify([s.from, s.line, s.column, s.to])}
							>
								{s.from}:{s.line} → {s.to}
								{s.inferred && " (inferred by path)"}
								{s.text && <pre>{s.text}</pre>}
							</button>
						))}
					</details>
					<button
						type="button"
						aria-label={`Reveal ${key}`}
						title="Reveal on map"
						onClick={() => reveal(key)}
					>
						<ChevronRight size={16} />
					</button>
				</div>
			))}
			{entries.length > limit && (
				<button type="button" onClick={() => more(limit + 30)}>
					Show more ({entries.length - limit} hidden)
				</button>
			)}
		</section>
	);
}
function Coverage({ path }: { path: string }) {
	const highlight = useView((s) => s.highlight);
	const [limit, more] = useState(20);
	const matching = highlight
		? files.filter(
				(p) =>
					(!path || p.startsWith(`${path}/`)) && matches.get(highlight)?.has(p),
			)
		: [];

	if (files.includes(path)) {
		const state = status(repo, path);
		const analysis = repo.analysis[path];
		return (
			<div className="coverage" data-state={state}>
				<b>{language(path) ?? "Unsupported file"}</b> · {state}
				{state === "Analyzed" && repo.analysis[path].imports.length === 0 && (
					<p>No imports or includes found.</p>
				)}
				{analysis?.recovery?.length && (
					<p>
						{analysis.recovery.join(", ")} · {analysis.rawErrors} initial
						diagnostics
					</p>
				)}
				{state === "Partial" && (
					<p>
						{analysis.imports.length || analysis.definitions.length
							? "Partial results. Some symbols or dependencies may be missing."
							: "No symbols or imports recovered."}
					</p>
				)}
			</div>
		);
	}
	const { counts, total, languages, empty, recovered } = coverage(repo, path);
	const supported = total - counts["Tree only"];
	if (!total) return null;
	return (
		<div className="coverage">
			<b>Analysis coverage</b>
			<span>
				{counts.Analyzed} / {total}
			</span>
			{supported > 0 && (
				<p>
					{((100 * counts.Analyzed) / supported).toFixed(1)}% of {supported}{" "}
					supported files parsed cleanly
				</p>
			)}
			<div className="meter">
				{Object.entries(counts).map(([label, n]) => (
					<i
						key={label}
						data-state={label}
						style={{ width: `${(n / total) * 100}%` }}
					/>
				))}
			</div>
			{Object.entries(counts).map(
				([label, n]) =>
					n > 0 && (
						<button
							type="button"
							className="category"
							data-state={label}
							key={label}
							aria-pressed={highlight === label}
							onClick={() => {
								more(20);
								set({ highlight: highlight === label ? "" : label });
							}}
						>
							{label}
							<span>{n}</span>
						</button>
					),
			)}
			{highlight && (
				<div className="matchList">
					<button type="button" onClick={() => set({ highlight: "" })}>
						Clear highlight ×
					</button>
					{matching.slice(0, limit).map((file) => (
						<button type="button" key={file} onClick={() => reveal(file)}>
							{file}
						</button>
					))}
					{matching.length > limit && (
						<button type="button" onClick={() => more(limit + 20)}>
							Show more
						</button>
					)}
				</div>
			)}
			{recovered > 0 && <p>{recovered} clean after recovery</p>}
			{counts.Partial > 0 && (
				<p>
					{counts.Partial - empty} partial with results · {empty} without
					results
				</p>
			)}
			{!path && repo.buildEntries !== undefined && (
				<p>{repo.buildEntries} build configurations</p>
			)}
			<details>
				<summary>File types</summary>
				{Array.from(languages, ([name, n]) => (
					<div key={name}>
						{name}
						<span>{n}</span>
					</div>
				))}
				<p>
					Coverage counts files parsed without syntax errors. External and
					unresolved references are listed separately.
				</p>
			</details>
		</div>
	);
}
function Resolution({
	path,
	notes,
}: {
	path: string;
	notes: typeof repo.issues;
}) {
	const local = sites.filter(
		(s) => !path || s.from === path || s.from.startsWith(`${path}/`),
	);
	const inferred = local.filter((s) => s.inferred).length;
	const ambiguous = notes.filter(
		(n) => n.ambiguous || n.message.startsWith("Ambiguous"),
	).length;
	const external = notes.filter((n) => n.external).length;
	const unresolved = notes.filter(
		(n) =>
			!n.external && !n.ambiguous && /^(Unresolved|Computed)/.test(n.message),
	).length;
	if (!local.length && !ambiguous && !external && !unresolved) return null;
	return (
		<details className="resolution">
			<summary>Dependency resolution</summary>
			<div>
				Local links <span>{local.length - inferred}</span>
			</div>
			<div>
				Inferred links <span>{inferred}</span>
			</div>
			<div>
				Ambiguous <span>{ambiguous}</span>
			</div>
			<div>
				Unresolved <span>{unresolved}</span>
			</div>
			<div>
				External or unknown <span>{external}</span>
			</div>
		</details>
	);
}
function AnalysisPanel({ path }: { path: string }) {
	const info = Object.hasOwn(repo.analysis, path)
		? repo.analysis[path]
		: undefined;
	const [shown, show] = useState(50);
	const notes = repo.issues.filter(
		(i) => !path || i.path === path || i.path.startsWith(`${path}/`),
	);
	return (
		<>
			<Coverage path={path} />
			<Resolution path={path} notes={notes} />

			{info && (
				<>
					<button
						type="button"
						className="clear"
						onClick={() => openSource(path)}
					>
						<FileCode2 size={15} />
						View source
					</button>
					<details open={info.definitions.length <= 10}>
						<summary>Definitions ({info.definitions.length})</summary>
						{info.definitions.slice(0, shown).map((d) => (
							<button
								type="button"
								className="jump"
								onClick={() => openSource(path, d.line, d.column)}
								key={`${d.line}-${d.column}`}
							>
								{d.kind} {d.name} · L{d.line}–{d.endLine}
								{d.signature && <span> · Clang {d.signature}</span>}
							</button>
						))}
						{info.definitions.length > shown && (
							<button type="button" onClick={() => show(shown + 50)}>
								Show more
							</button>
						)}
					</details>
					<details>
						<summary>Imports and includes ({info.imports.length})</summary>
						{info.imports.map((d) => (
							<button
								type="button"
								className="jump"
								onClick={() => openSource(path, d.line, d.column)}
								key={`${d.line}-${d.column}`}
							>
								L{d.line} {d.text}
							</button>
						))}
					</details>
				</>
			)}
			{[false, true].map((external) => {
				const issues = notes.filter((i) => Boolean(i.external) === external);
				return (
					issues.length > 0 && (
						<details key={String(external)}>
							<summary>
								{external ? "External or unresolved" : "Index notes"} (
								{issues.length})
							</summary>
							{issues.slice(0, shown).map((i, index) => (
								<code key={JSON.stringify([index, i])}>
									{i.path}
									{i.line ? ` · L${i.line}` : ""} — {i.message}
								</code>
							))}
							{issues.length > shown && (
								<button type="button" onClick={() => show(shown + 50)}>
									Show more
								</button>
							)}
						</details>
					)
				);
			})}
		</>
	);
}
function Inspector({ links }: { links: ReturnType<typeof project> }) {
	const { sel } = useView();
	const [query, filter] = useState("");
	const groups = roots.filter((r) =>
		r.path.toLowerCase().includes(query.toLowerCase()),
	);
	const [limit, more] = useState(50);
	return (
		<aside>
			<h3>
				<Network size={16} />
				Inspector
				<button
					type="button"
					title="Close inspector"
					onClick={() => set({ panel: false })}
				>
					<X size={16} />
				</button>
			</h3>
			{sel ? (
				<>
					<h2>{sel.split("/").at(-1)}</h2>
					<code>{sel}</code>
					<AnalysisPanel key={sel} path={sel} />
					{(!files.includes(sel) || Object.hasOwn(repo.analysis, sel)) && (
						<Relations group={links.outgoing} inward={false} />
					)}
					<Relations group={links.incoming} inward />
					<button
						type="button"
						className="clear"
						onClick={() => set({ sel: "", highlight: "" })}
					>
						Clear selection <small>Esc</small>
					</button>
				</>
			) : (
				<>
					<h2>{repo.name}</h2>
					<p>
						{sample
							? "Sample repository · Python"
							: files.length
								? "Local repository"
								: "No visible files"}
					</p>
					<AnalysisPanel path="" />
					<div className="metrics">
						{[
							[sample ? "Packages" : "Top level", roots.length],
							["Files", files.length],
							["Imports", sites.length],
						].map(([s, n]) => (
							<div key={s}>
								<b>{n}</b>
								{s}
							</div>
						))}
					</div>
					<section>
						<h3>Outgoing imports</h3>
						<input
							className="groupSearch"
							type="search"
							aria-label="Filter top-level groups"
							placeholder="Filter top-level groups…"
							value={query}
							onChange={(e) => {
								filter(e.target.value);
								more(50);
							}}
						/>
						{!groups.length && <p>No matches</p>}
						{groups.slice(0, limit).map(({ path: p }) => {
							const n = rootCounts.get(p) ?? 0;
							return (
								<button
									type="button"
									key={p}
									className="bar"
									onClick={() => reveal(p)}
								>
									{p}
									<span>
										<i
											style={{
												width: `${(n * 100) / maxImports}%`,
												background: colors.get(p),
											}}
										/>
									</span>
									{n}
								</button>
							);
						})}
						{groups.length > limit && (
							<button type="button" onClick={() => more(limit + 50)}>
								Show more ({groups.length - limit} hidden)
							</button>
						)}
					</section>
					<div className="hint">
						<MousePointer2 size={17} />
						Select a file or folder to trace its imports. Use the chevrons to
						expand folders.
					</div>
				</>
			)}
		</aside>
	);
}
const fitOptions = { padding: 0.23, maxZoom: 1.25 };
function Zoom() {
	const flow = useReactFlow(),
		{ zoom } = useViewport();
	return (
		<div className="zoom">
			<button type="button" title="Zoom out" onClick={() => flow.zoomOut()}>
				<Minus />
			</button>
			{Math.round(zoom * 100)}%
			<button type="button" title="Zoom in" onClick={() => flow.zoomIn()}>
				<Plus />
			</button>
			<button
				type="button"
				title="Fit map"
				onClick={() => flow.fitView(fitOptions)}
			>
				<Maximize />
			</button>
		</div>
	);
}
function App() {
	const [dark, setDark] = useState(
		() => localStorage.getItem("theme") !== "light",
	);
	const mode = dark ? "dark" : "light";
	useLayoutEffect(() => {
		document.documentElement.style.colorScheme = mode;
	}, [mode]);

	const { open, basis, sel, panel, source, focus } = useView();
	const [searching, search] = useState(false);
	const history = useHistory();
	useLayoutEffect(() => {
		camera = flow;
	});

	const flow = useReactFlow();
	const allLinks = useMemo(() => project(sites, sel, open), [sel, open]);
	const nearby = useMemo(() => neighborhood(allLinks, sel), [allLinks, sel]);
	const scoped = focus ? nearby : null;
	const links = scoped?.links ?? allLinks;
	const viewport =
		useStore((s) => s.width) || Math.max(320, window.innerWidth - 288);
	const base = useMemo(() => layout(rows, basis, viewport), [basis, viewport]);
	const cards = useMemo(() => {
		if (scoped)
			return layout(
				rows.filter((r) => scoped.paths.has(r.path)),
				open,
				viewport,
			);
		return open === basis
			? base
			: layout(rows, open, viewport, assignments(base));
	}, [base, basis, open, scoped, viewport]);
	const points = useMemo(() => anchors(cards), [cards]);
	useLayoutEffect(() => {
		if (!pendingReveal) return;
		const p = points.get(pendingReveal);
		pendingReveal = undefined;
		if (p) flow.setCenter(p.x + Math.min(p.w, width) / 2, p.mid, { zoom: 1 });
	}, [flow, points]);
	const nodes = useMemo(
		() =>
			cards.map((card) => ({
				id: card.rows[0].path,
				type: "groupCard",
				position: { x: card.x, y: card.y },
				width: card.w,
				height: card.h,
				data: { card, links },
			})),
		[cards, links],
	);
	useEffect(() => {
		function key(e: KeyboardEvent) {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				search(true);
				return;
			}
			if (searching) return;
			if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
				e.preventDefault();
				travel(e.key === "ArrowLeft" ? "back" : "forward");
			}
			if (e.key === "Escape") {
				if (source) closeSource();
				else set({ sel: "", highlight: "" });
			}
		}
		window.addEventListener("keydown", key);
		return () => window.removeEventListener("keydown", key);
	}, [searching, source]);
	return (
		<>
			{" "}
			<header>
				<span className="logo">
					<Boxes size={22} />
				</span>
				<b>Codebase Explorer</b>
				<span className="crumb">/　 {repo.name}</span>
				{sample ? (
					<span className="sample">Sample</span>
				) : (
					<button
						type="button"
						onClick={() => {
							sessionStorage.setItem("rescan", "1");
							location.reload();
						}}
					>
						Refresh index
					</button>
				)}
				<button
					type="button"
					title={dark ? "Switch to light mode" : "Switch to dark mode"}
					onClick={() => {
						localStorage.setItem("theme", dark ? "light" : "dark");
						setDark(!dark);
					}}
				>
					{dark ? <Sun size={18} /> : <Moon size={18} />}
				</button>
				<button
					type="button"
					title="Toggle inspector"
					onClick={() => set({ panel: !panel })}
				>
					<PanelRight size={18} />
				</button>
			</header>
			<div className="trail">
				<button
					type="button"
					title="Back"
					disabled={!history.back.length}
					onClick={() => travel("back")}
				>
					<ArrowLeft size={16} />
				</button>
				<button
					type="button"
					title="Forward"
					disabled={!history.forward.length}
					onClick={() => travel("forward")}
				>
					<ArrowRight size={16} />
				</button>
				<div
					className="crumbs"
					key={sel}
					ref={(el) => {
						if (el) el.scrollLeft = el.scrollWidth;
					}}
				>
					<button
						type="button"
						onClick={() => {
							set({ sel: "", highlight: "" });
							flow.fitView(fitOptions);
						}}
					>
						{repo.name}
					</button>
					{sel &&
						[...ancestors(sel), sel].map((path) => (
							<button
								type="button"
								aria-label={`Go to ${path}`}
								key={path}
								onClick={() => reveal(path)}
							>
								<ChevronRight size={13} />
								{path.split("/").at(-1)}
							</button>
						))}
				</div>
				<button
					className="lookup"
					type="button"
					aria-label="Search paths and symbols"
					onClick={() => search(true)}
				>
					<Search size={15} />
					<span>Search paths and symbols</span>
					<small>Ctrl / ⌘ K</small>
				</button>
			</div>
			{searching && (
				<Finder
					find={find}
					close={() => search(false)}
					choose={(path, line) => {
						search(false);
						reveal(path, line);
					}}
				/>
			)}
			<main>
				<div className="workspace">
					<nav>
						{presets.map((name, i) => {
							if (i === 1 && !rows.some((r) => r.depth === 1 && r.count))
								return null;
							const target = expanded(i);
							return (
								<button
									type="button"
									key={name}
									aria-pressed={
										target.size === open.size &&
										[...target].every((p) => open.has(p))
									}
									onClick={() => {
										change(target, true);
										requestAnimationFrame(() => flow.fitView(fitOptions));
									}}
								>
									{name}
								</button>
							);
						})}
					</nav>
					{sel && (nearby.total > 0 || focus) && (
						<div className="focusBar">
							<button
								type="button"
								aria-pressed={!!focus}
								onClick={() => {
									if (focus) {
										set({ focus: null });
										flow.setViewport(focus);
										return;
									}
									set({ focus: flow.getViewport(), source: null });
									requestAnimationFrame(() => flow.fitView(fitOptions));
								}}
							>
								<Network size={15} />
								{focus ? "Exit focus" : "Focus neighbors"}
							</button>
							<small>
								{focus
									? `${nearby.hidden} hidden`
									: `${nearby.total} neighbors`}
							</small>
						</div>
					)}
					<ReactFlow
						colorMode={mode}
						nodes={nodes}
						nodeTypes={types}
						nodesDraggable={false}
						nodesConnectable={false}
						elementsSelectable={false}
						fitView
						fitViewOptions={fitOptions}
						minZoom={0.03}
						maxZoom={2}
						onPaneClick={() => set({ sel: "", highlight: "" })}
					>
						<Background gap={19} size={1.25} color="var(--dots)" />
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
													d={route(
														cards,
														points,
														isIn ? p : sel,
														isIn ? sel : p,
														isIn,
													)}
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
					</ReactFlow>
					<Zoom />
					{source && (
						<Drawer
							key={source.path}
							target={source}
							hash={repo.analysis[source.path].sourceHash ?? ""}
							close={closeSource}
						/>
					)}
					<div className="legend">
						<ArrowUpRight color="var(--out)" />
						Imports <ArrowDownLeft color="var(--in)" />
						Imported by
					</div>
				</div>
				{panel && <Inspector key={sel} links={allLinks} />}
			</main>
		</>
	);
}
app.render(
	<ReactFlowProvider>
		<App />
	</ReactFlowProvider>,
);
