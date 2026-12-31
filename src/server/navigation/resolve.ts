import type { Candidate, Resolution } from "../../navigation";
import { family } from "../../symbols";
import { type Facts, identity, type Occurrence } from "./facts";

export function candidate(path: string, o: Occurrence): Candidate {
	const { line, column, name, role: kind, owner } = o;
	return {
		path,
		line,
		column,
		name,
		kind,
		owner,
		arity: o.arity,
		id: identity(path, o),
	};
}
export function result(
	matches: Candidate[],
	reason: string,
	strong = true,
): Resolution {
	return {
		matches,
		reason,
		confidence: !matches.length
			? "Unresolved"
			: matches.length > 1
				? "Ambiguous"
				: strong
					? "Resolved"
					: "Probable",
	};
}

export function visibleBindings(f: Facts, o: Occurrence, name = o.name) {
	const native = family(f.path) === "native";
	for (let scope = o.scope; scope >= 0; scope = f.parents[scope]) {
		const found = f.items.filter(
			(d) =>
				d.name === name &&
				d.scope === scope &&
				d.role !== "use" &&
				d.role !== "call",
		);
		if (!found.length) continue;
		const visible = found.filter(
			(d) =>
				(!native && d.role !== "local") ||
				d.line < o.line ||
				(d.line === o.line && d.column <= o.column),
		);
		if (!visible.length && !native) return [];
		if (visible.length) return visible;
	}
	return undefined;
}
export function local(f: Facts, o: Occurrence): Resolution | undefined {
	if (o.role !== "use" && o.role !== "call")
		return result([candidate(f.path, o)], "Declaration");
	const bindings = visibleBindings(f, o);
	if (!bindings) return;
	return result(
		bindings.map((d) => candidate(f.path, d)),
		bindings.length ? "Nearest lexical scope" : "Binding declared later",
	);
}
