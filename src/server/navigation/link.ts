import type { Site } from "../../graph/dependencies";
import type { Candidate, Resolution } from "../../navigation";
import type { Facts, Occurrence } from "./facts";
import { local, result } from "./resolve";

export function imported(f: Facts, o: Occurrence) {
	for (let scope = o.scope; scope >= 0; scope = f.parents[scope]) {
		const alias = f.aliases.find(
			(a) => a.name === (o.qualifier ?? o.name) && a.scope === scope,
		);
		if (alias) return alias;
	}
}

export function link(
	f: Facts,
	o: Occurrence,
	pool: Candidate[],
	sites: Site[],
): Resolution {
	const binding = o.qualifier ? undefined : local(f, o);
	if (binding?.matches.every((d) => d.kind !== "prototype")) return binding;
	const alias = imported(f, o);
	const deps = sites.filter((s) => s.from === f.path);
	const name =
		alias && !["*", "default"].includes(alias.original)
			? alias.original
			: o.name;
	let matches = pool.filter((d) => d.name === name);
	if (alias) {
		const paths = new Set(
			deps.filter((s) => s.line === alias.line).map((s) => s.to),
		);
		const exact = (alias.original === "default" ? pool : matches).filter(
			(d) => paths.has(d.path) && !d.owner,
		);
		return result(exact, "Import binding", alias.original !== "default");
	}
	if (o.qualifier) {
		const qualified = matches.filter((d) => d.owner === o.qualifier);
		if (qualified.length) return result(qualified, "Qualified name", false);
	}
	const direct = matches.filter((d) => deps.some((s) => s.to === d.path));
	const bodies = matches.filter((d) => d.kind === "function");
	if (
		bodies.length &&
		matches.every((d) => d.kind === "function" || d.kind === "prototype") &&
		new Set(matches.map((d) => d.owner)).size === 1
	)
		matches = bodies;
	else if (direct.length) matches = direct;
	if (!matches.length && binding) return binding;
	const answer = result(matches, "Matching name", false);
	if (matches.length === 1) {
		if (direct.length) answer.reason = "Dependency or implementation";
		else answer.confidence = "Textual";
	}
	return answer;
}
