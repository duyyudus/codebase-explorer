import type { SgNode } from "@ast-grep/napi";
import type { Candidate } from "../../navigation";
export function typeHint(node: SgNode) {
	const value = node.field("value") ?? node.field("right");
	const declared = node.field("type")?.text().replace(/^:\s*/, "");
	const constructed = value?.field("constructor") ?? value?.field("function");
	return declared && declared !== "auto" ? declared : constructed?.text();
}
export function arity(list?: SgNode | null) {
	if (!list || /\.\.\.|\*\*|=|\bself\b|\bcls\b/.test(list.text())) return;
	const args = list
		.children()
		.filter((n) => n.isNamed() && n.kind() !== "comment");
	return args.length === 1 && args[0].text() === "void" ? 0 : args.length;
}
export function narrow(matches: Candidate[], argc?: number) {
	if (argc === undefined || matches.length < 2) return matches;
	const compatible = matches.filter(
		(d) => d.arity === undefined || d.arity === argc,
	);
	return compatible.length ? compatible : matches;
}
