import type { Location } from "../../guide";
import type { Snapshot } from "../../index-model";
import { readText, sourceAt } from "../indexing/source";
export type Sources = Map<string, string>;
export async function sources(root: string, repo: Snapshot) {
	const texts: Sources = new Map();
	const paths = Object.keys(repo.analysis)
		.filter(
			(p) =>
				/\.(py|[cm]?[jt]sx?)$/.test(p) &&
				repo.analysis[p].sourceHash &&
				!/(^|\/)(vendor|tests?|third.party)\//.test(p),
		)
		.sort();
	for (let i = 0; i < paths.length; i += 8) {
		const block = paths.slice(i, i + 8);
		const data = await Promise.all(
			block.map((p) => sourceAt(root, repo, p, repo.analysis[p].sourceHash)),
		);
		block.forEach((p, j) => {
			const s = data[j].source;
			if (s) texts.set(p, s);
		});
	}
	for (const p of repo.files.filter((p) => /(^|\/)pyproject\.toml$/.test(p))) {
		try {
			texts.set(p, await readText(root, p, 2));
		} catch {
			/* inaccessible manifest */
		}
	}
	return texts;
}
export function declared(repo: Snapshot, texts: Sources) {
	const entries: Location[] = [];
	for (const [path, s] of texts) {
		if (path.endsWith("pyproject.toml")) {
			const scripts = s.match(/^\[project\.scripts\][^[]*/m)?.[0] ?? "";
			for (const m of scripts.matchAll(
				/^\s*([\w.-]+)\s*=\s*["']([\w.]+):(\w+)["']/gm,
			)) {
				const suffix = m[2].replaceAll(".", "/") + ".py";
				const paths = [...texts.keys()].filter(
					(p) =>
						p.startsWith(path.slice(0, -14)) &&
						(p === suffix || p.endsWith("/" + suffix)),
				);
				if (paths.length !== 1) continue;
				const p = paths[0],
					d = repo.analysis[p]?.definitions.find(
						(d) => d.kind === "function" && d.name === m[3],
					);
				if (d)
					entries.push({
						path: p,
						line: d.line,
						label: "CLI · " + m[1] + " → " + m[3],
					});
			}
		}
		if (!path.endsWith(".py")) continue;
		const lines = s.split(/\r?\n/);
		for (const d of repo.analysis[path].definitions) {
			if (d.kind !== "function") continue;
			const match = lines[d.line - 2]?.match(
				/^\s*@\w+\.(get|post|put|patch|delete)\(\s*["']([^"']+)["']/,
			);
			if (match)
				entries.push({
					path,
					line: d.line,
					label: match[1].toUpperCase() + " " + match[2],
				});
		}
	}
	return entries.sort(
		(a, b) =>
			Number(b.label.startsWith("CLI")) - Number(a.label.startsWith("CLI")),
	);
}
