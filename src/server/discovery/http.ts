import type { Boundary, Location } from "../../guide";
import type { Sources } from "./roots";

function normalize(url: string) {
	return url
		.split("?")[0]
		.replace(/\$?\{[^}]+\}/g, "{}")
		.replace(/\/$/, "");
}
export function boundaries(texts: Sources, roots: Location[]) {
	const routes = new Map<string, Location[]>(),
		out: Boundary[] = [];
	const mounts = new Map<string, Set<string>>();
	for (const [p, s] of texts)
		if (p.endsWith(".py")) {
			for (const m of s.matchAll(
				/(\w+)\s*=\s*APIRouter\(\s*prefix=["']([^"']+)["']/g,
			)) {
				for (const r of s.matchAll(/(\w+)\.include_router\((\w+)\.router\)/g)) {
					if (m[1] !== r[1]) continue;
					const prefixes = mounts.get(r[2]) ?? new Set<string>();
					prefixes.add(m[2]);
					mounts.set(r[2], prefixes);
				}
			}
		}
	for (const r of roots) {
		if (!/^[A-Z]+ \//.test(r.label)) continue;
		const mod = r.path.split("/").pop()?.slice(0, -3) ?? "";
		const [method, path] = r.label.split(" ");
		const local =
			texts.get(r.path)?.match(/APIRouter\(\s*prefix=["']([^"']+)/)?.[1] ?? "";
		if (r.routeScope && !r.routePaths) continue;
		const paths =
			r.routePaths ??
			[...(mounts.get(mod) ?? [""])].map((prefix) => prefix + local + path);
		for (const url of new Set(paths.map(normalize))) {
			const key = method + " " + url;
			routes.set(key, [...(routes.get(key) ?? []), r]);
		}
	}
	for (const [path, s] of texts) {
		if (!/\.[cm]?[jt]sx?$/.test(path)) continue;
		const lines = s.split(/\r?\n/);
		const base = /fetch\(\x60\/api\$\{path\}/.test(s) ? "/api" : "";
		lines.forEach((line, i) => {
			const m = line.match(
				/(?:(apiPost|apiGet|apiDelete|fetch)(?:<[^>]+>)?\(\s*)?["'\x60](\/[^"'\x60\s]*)["'\x60]/,
			);
			if (!m) return;
			const explicit = lines
				.slice(i, i + 4)
				.join(" ")
				.match(/\bmethod:\s*["'](POST|GET|PUT|DELETE|PATCH)["']/)?.[1];
			const helper = m[1]?.startsWith("api");
			const method = helper
				? m[1].slice(3).toUpperCase()
				: (explicit ?? (m[1] ? "GET" : undefined));
			if (!method) return;
			const label = method + " " + normalize((helper ? base : "") + m[2]);
			const handlers = routes.get(label);
			if (handlers)
				out.push({
					client: { path, line: i + 1, label },
					handlers,
					sse:
						s.includes("text/event-stream") &&
						s.includes("parseSse(") &&
						!helper,
				});
		});
	}
	return out;
}
