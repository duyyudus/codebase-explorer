import c from "@ast-grep/lang-c";
import cpp from "@ast-grep/lang-cpp";
import python from "@ast-grep/lang-python";
import { registerDynamicLanguage, type SgNode } from "@ast-grep/napi";

registerDynamicLanguage({ python, c, cpp });
export function span(node: SgNode) {
	const { start, end } = node.range();
	return {
		line: start.line + 1,
		column: start.column + 1,
		endLine: end.line + 1,
		endColumn: end.column + 1,
	};
}
