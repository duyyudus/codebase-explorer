import { useReactFlow } from "@xyflow/react";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Toolbar } from "./components/Toolbar";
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
	const { find, sites } = useRepository();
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
			<Toolbar dark={dark} setDark={setDark} search={search} />{" "}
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
				<RepositoryMap allLinks={allLinks} mode={mode} />{" "}
				<AnalysisContext.Provider value={job}>
					{panel && <Inspector key={sel} links={allLinks} />}
				</AnalysisContext.Provider>
			</main>
		</>
	);
}
