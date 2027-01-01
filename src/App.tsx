import { useReactFlow } from "@xyflow/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { workspaceHeaders } from "./api/repository";
import { Toolbar } from "./components/Toolbar";
import { GuideView } from "./features/architecture/GuideView";
import { FlowView } from "./features/flow/FlowView";
import {
	AnalysisContext,
	useAnalysisJob,
} from "./features/inspector/analysisJob";
import { Inspector } from "./features/inspector/Inspector";
import { RepositoryMap } from "./features/map/RepositoryMap";
import { Finder } from "./features/search/SearchDialog";
import { project } from "./graph/dependencies";
import { closeSource, reveal } from "./state/actions";
import { bindCamera, set, travel } from "./state/history";
import { useRepository } from "./state/repository";
import { useView } from "./state/view";
export function App() {
	const job = useAnalysisJob();
	const [view, switchView] = useState<"code" | "architecture" | "flow">("code");
	const architecture = view === "architecture";
	const [destination, openWorkflow] = useState({
		index: -1,
		version: 0,
	});
	const [focus, focusRole] = useState({ role: "", version: 0 });
	const [seenFlow, markFlow] = useState(false);
	const [visited, visit] = useState(false);
	const { find, sites, repo } = useRepository();
	const { remember } = job;
	const initial = useRef(repo);
	useEffect(() => {
		if (architecture) visit(true);
		if (view === "flow") markFlow(true);
	}, [architecture, view]);

	useEffect(() => {
		const controller = new AbortController();
		let interacted = false;
		const touched = () => {
			interacted = true;
		};
		window.addEventListener("pointerdown", touched);
		window.addEventListener("keydown", touched);
		window.addEventListener("wheel", touched);
		fetch("/api/overview", {
			headers: { ...workspaceHeaders(), "x-explorer": "overview" },
			signal: controller.signal,
		})
			.then((r) => (r.ok ? r.json() : null))
			.then((data) => {
				if (!controller.signal.aborted && data?.saved) {
					remember((current) => current ?? data.saved);
					if (
						initial.current === repo &&
						!interacted &&
						!useView.getState().sel &&
						!useView.getState().source
					)
						switchView("architecture");
				}
			})
			.catch(() => {})
			.finally(cleanup);
		function cleanup() {
			window.removeEventListener("pointerdown", touched);
			window.removeEventListener("keydown", touched);
			window.removeEventListener("wheel", touched);
		}
		return () => {
			controller.abort();
			cleanup();
		};
	}, [repo, remember]);
	const [dark, setDark] = useState(
		() => localStorage.getItem("theme") !== "light",
	);
	const mode = dark ? "dark" : "light";
	useLayoutEffect(() => {
		document.documentElement.style.colorScheme = mode;
	}, [mode]);

	const { open, sel, panel, source } = useView();
	const [searching, search] = useState(false);
	useLayoutEffect(() => {
		bindCamera(flow);
	});

	const flow = useReactFlow();
	const allLinks = useMemo(() => project(sites, sel, open), [sites, sel, open]);
	useEffect(() => {
		function key(e: KeyboardEvent) {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				search(true);
				return;
			}
			if (searching) return;
			if (view !== "code") {
				if (e.key === "Escape") switchView("code");
				return;
			}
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
	}, [searching, source, view]);
	return (
		<>
			<Toolbar
				view={view}
				switchView={switchView}
				dark={dark}
				setDark={setDark}
				search={search}
			/>{" "}
			{searching && (
				<Finder
					find={find}
					close={() => search(false)}
					choose={(path, line) => {
						search(false);
						switchView("code");
						reveal(path, line);
					}}
				/>
			)}
			<AnalysisContext.Provider value={job}>
				{(visited || architecture) && (
					<div hidden={!architecture}>
						<GuideView
							focus={focus}
							workflow={(index) => {
								openWorkflow({ index, version: destination.version + 1 });
								switchView("flow");
							}}
							code={() => switchView("code")}
						/>
					</div>
				)}
				{(seenFlow || view === "flow") && (
					<div hidden={view !== "flow"}>
						<FlowView
							key={destination.version}
							initial={destination.index}
							architecture={(role) => {
								focusRole({ role, version: focus.version + 1 });
								switchView("architecture");
							}}
							active={view === "flow"}
							code={() => switchView("code")}
						/>
					</div>
				)}
				<main className={view !== "code" ? "underGuide" : ""}>
					<RepositoryMap allLinks={allLinks} mode={mode} />{" "}
					{panel && <Inspector key={sel} links={allLinks} />}
				</main>
			</AnalysisContext.Provider>
		</>
	);
}
