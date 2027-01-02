import { parse } from "@ast-grep/napi";
import "../analyzers/parsers";
import type { Location } from "../../guide";
import type { Snapshot } from "../../index-model";
import { readText, sourceAt } from "../indexing/source";
// Flask converters such as <int:id> use the same placeholder as other routers.
export const routePath = (url: string) =>
	url.replace(/<(?:[^<>]*:)?(\w+)>/g, "{$1}") || "/";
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
				const modulePath = m[2].replaceAll(".", "/");
				const suffixes = [modulePath + ".py", modulePath + "/__init__.py"];
				const paths = [...texts.keys()].filter(
					(p) =>
						p.startsWith(path.slice(0, -14)) &&
						suffixes.some((suffix) => p === suffix || p.endsWith("/" + suffix)),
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
		const flask = /^\s*(?:from|import)\s+(?:flask|quart)\b/m.test(s);
		if (
			!/@\w+\.(get|post|put|patch|delete)\s*\(/.test(s) &&
			!(flask && /@\w+\.route\s*\(/.test(s))
		)
			continue;
		const functions = new Set(
			repo.analysis[path].definitions
				.filter((d) => d.kind === "function" || d.kind === "method")
				.map((d) => d.line),
		);
		const root = parse("python", s).root();
		const aliased = new Set<number>();
		for (const node of root.findAll({ rule: { kind: "decorator" } })) {
			const fn = node.parent()?.field("definition");
			if (fn?.kind() !== "function_definition") continue;
			const line = fn.range().start.line + 1;
			if (!functions.has(line)) continue;
			const call = node.children().find((c) => c.kind() === "call");
			const method = call
				?.field("function")
				?.text()
				.match(/^(\w+)\.(get|post|put|patch|delete|route)$/);
			const first = call
				?.field("arguments")
				?.children()
				.find((c) => c.isNamed() && c.kind() !== "comment");
			const literal =
				first?.kind() === "string" &&
				first.text().match(/^(['"])(\/[^'"\s]*|)\1$/);
			let verb = method?.[2].toUpperCase();
			if (verb === "ROUTE") {
				// Aliases of one Flask view share a handler and need one entry.
				if (!flask || aliased.has(line)) continue;
				if (literal) aliased.add(line);
				verb =
					call
						?.field("arguments")
						?.children()
						.find((c) => c.field("name")?.text() === "methods")
						?.field("value")
						?.text()
						.match(/\b(GET|POST|PUT|PATCH|DELETE)\b/)?.[1] ?? "GET";
			}
			if (method && literal)
				entries.push({
					path,
					line,
					router:
						method[1] +
						"@" +
						(fn
							.ancestors()
							.find(
								(n) =>
									n.kind() === "function_definition" ||
									// A class body may bind its own router.
									(n.kind() === "class_definition" &&
										new RegExp("^\\s+" + method[1] + "\\s*=", "m").test(
											n.text(),
										)),
							)
							?.range().start.line ?? "module"),
					label: verb + " " + routePath(literal[2]),
				});
		}
	}
	return entries.sort(
		(a, b) =>
			Number(b.label.startsWith("CLI")) - Number(a.label.startsWith("CLI")),
	);
}
