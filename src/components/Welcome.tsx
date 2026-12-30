import {
	ArrowRight,
	ArrowUp,
	Boxes,
	ChevronRight,
	Folder,
	FolderOpen,
	FolderSearch,
	House,
	Monitor,
	Moon,
	Store,
	Sun,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
	chooseFolder,
	type Listing,
	listFolders,
	loadShortcuts,
	type Shortcuts,
} from "../api/repository";

export function Welcome({ start }: { start: () => void }) {
	const [dark, setDark] = useState(
		document.documentElement.style.colorScheme === "dark",
	);
	const [shortcuts, configure] = useState<Shortcuts>();
	const [path, change] = useState("");
	const folder = path.trim().replace(/^"(.*)"$/, "$1");
	const [listing, list] = useState<Listing>();
	const [error, fail] = useState("");
	const [busy, wait] = useState(false);
	const last = sessionStorage.getItem("lastFolder");
	useEffect(() => {
		loadShortcuts()
			.then(configure)
			.catch(() =>
				fail(
					"Could not connect to the local explorer. Restart it and reload this page.",
				),
			);
	}, []);
	async function run(action: () => Promise<void>) {
		wait(true);
		fail("");
		try {
			await action();
		} catch (e) {
			fail(e instanceof Error ? e.message : "Could not open this folder.");
		} finally {
			wait(false);
		}
	}
	function browse(target = folder || shortcuts?.home) {
		void run(async () => {
			const data = await listFolders(target);
			list(data);
			change(data.path);
		});
	}
	function open(target?: string) {
		void run(async () => {
			await chooseFolder(target);
			if (target) sessionStorage.setItem("lastFolder", target);
			start();
		});
	}
	const projects = [...new Set([shortcuts?.suggested, last])].filter(
		(s): s is string => !!s,
	);
	return (
		<div className="welcome">
			<header>
				<span className="logo">
					<Boxes size={22} />
				</span>
				<b>Codebase Explorer</b>
				<button
					type="button"
					title={dark ? "Switch to light mode" : "Switch to dark mode"}
					onClick={() => {
						const theme = dark ? "light" : "dark";
						localStorage.setItem("theme", theme);
						document.documentElement.style.colorScheme = theme;
						setDark(!dark);
					}}
				>
					{dark ? <Sun size={18} /> : <Moon size={18} />}
				</button>
			</header>
			<div className="welcomeBody">
				<div className="chooser">
					<div className="welcomeMark">
						<FolderOpen size={30} strokeWidth={1.7} />
					</div>
					<h1>Open a codebase</h1>
					<p>Choose a local folder to explore its files and dependencies.</p>
					<form
						onSubmit={(e) => {
							e.preventDefault();
							if (folder) open(folder);
							else browse();
						}}
					>
						<label htmlFor="projectPath">Project folder</label>
						<div className="pathEntry">
							<input
								id="projectPath"
								placeholder="Paste an absolute folder path"
								spellCheck={false}
								disabled={busy}
								value={path}
								onChange={(e) => {
									change(e.target.value);
									fail("");
									list(undefined);
								}}
							/>
							<button
								type="button"
								disabled={busy || !shortcuts}
								onClick={() => browse()}
							>
								<FolderSearch size={17} />
								Browse
							</button>
						</div>
						{listing && (
							<div className="folderPicker">
								<div>
									<button
										type="button"
										title="Home folder"
										disabled={busy}
										onClick={() => browse(shortcuts?.home)}
									>
										<House size={16} />
									</button>
									<button
										type="button"
										title="Parent folder"
										disabled={busy || !listing.parent}
										onClick={() => browse(listing.parent ?? undefined)}
									>
										<ArrowUp size={16} />
									</button>
									<span>{listing.children.length} folders</span>
									<button type="button" onClick={() => list(undefined)}>
										Done
									</button>
								</div>
								<div className="folderList" key={listing.path}>
									{listing.children.map((entry) => (
										<button
											disabled={busy}
											type="button"
											key={entry.path}
											onClick={() => browse(entry.path)}
										>
											<Folder size={16} />
											<span>{entry.name}</span>
											<ChevronRight size={15} />
										</button>
									))}
									{!listing.children.length && (
										<p>No subfolders. You can open this folder.</p>
									)}
								</div>
							</div>
						)}
						{error && <p role="alert">{error}</p>}
						<button
							className="openProject"
							disabled={busy || !shortcuts}
							type="submit"
						>
							{folder ? "Open folder" : "Choose a folder"}{" "}
							<ArrowRight size={17} />
						</button>
					</form>
					<div className="quickOpen">Quick access</div>
					{projects.map((project) => (
						<button
							className="projectLink"
							key={project}
							disabled={busy}
							type="button"
							onClick={() => open(project)}
						>
							<Folder size={20} />
							<span>
								<b>{project.split(/[\\/]/).filter(Boolean).pop()}</b>
								<span>{project}</span>
							</span>
							<ChevronRight size={16} />
						</button>
					))}
					<button
						type="button"
						disabled={busy}
						className="projectLink"
						onClick={() => open()}
					>
						<Store size={20} />
						<span>
							<b>Storefront demo</b>
							<span>Explore a sample Python project</span>
						</span>
						<ChevronRight size={16} />
					</button>
				</div>
				<div className="localNote">
					<Monitor size={14} /> Files are analyzed on this computer
				</div>
			</div>
		</div>
	);
}
