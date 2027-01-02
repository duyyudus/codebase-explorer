import { useReactFlow } from "@xyflow/react";
import {
	ArrowLeft,
	ArrowRight,
	Bot,
	Boxes,
	ChevronRight,
	FolderOpen,
	Moon,
	PanelRight,
	Search,
	Sun,
} from "lucide-react";
import { useCallback, useState } from "react";
import { ancestors } from "../graph/tree";
import { settingsName } from "../intelligence";
import { reveal } from "../state/actions";
import { useSettingsRequest } from "../state/endpoint";
import { set, travel, useHistory } from "../state/history";
import { useRepository } from "../state/repository";
import { fitOptions, useView } from "../state/view";
import { ModelSettings } from "./ModelSettings";
import { RefreshIndex } from "./RefreshIndex";
export function Toolbar({
	view,
	switchView,
	dark,
	setDark,
	search,
}: {
	view: "code" | "architecture" | "flow";
	switchView: (v: "code" | "architecture" | "flow") => void;
	dark: boolean;
	setDark: (v: boolean) => void;
	search: (v: boolean) => void;
}) {
	const { repo, sample } = useRepository();
	const { sel, panel } = useView();
	const flow = useReactFlow();
	const history = useHistory();
	const [settings, configure] = useState(false);
	useSettingsRequest(useCallback(() => configure(true), []));
	return (
		<>
			{" "}
			<header>
				<span className="logo">
					<Boxes size={22} />
				</span>
				<b>Codebase Explorer</b>
				<span className="crumb">/　 {repo.name}</span>
				{sample ? <span className="sample">Sample</span> : <RefreshIndex />}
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
					title={settingsName}
					aria-label={settingsName}
					onClick={() => configure(true)}
				>
					<Bot size={18} />
				</button>
				<button
					type="button"
					title="Toggle inspector"
					onClick={() => {
						switchView("code");
						set({ panel: view !== "code" || !panel });
					}}
				>
					<PanelRight size={18} />
				</button>
				<button
					type="button"
					title="Close codebase and return to Welcome"
					aria-label="Close codebase"
					onClick={() => location.reload()}
				>
					<FolderOpen size={17} />
					<span className="exitLabel">Close</span>
				</button>
			</header>
			{settings && <ModelSettings close={() => configure(false)} />}
			<div className="trail">
				<div className="viewTabs">
					<button
						type="button"
						aria-pressed={view === "code"}
						onClick={() => switchView("code")}
					>
						Code
					</button>
					<button
						type="button"
						aria-pressed={view === "architecture"}
						onClick={() => switchView("architecture")}
					>
						Architecture
					</button>
					<button
						type="button"
						aria-pressed={view === "flow"}
						onClick={() => switchView("flow")}
					>
						Flow
					</button>
				</div>
				{view === "code" && (
					<>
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
					</>
				)}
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
		</>
	);
}
