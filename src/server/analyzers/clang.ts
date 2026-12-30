import { relative, resolve, sep } from "node:path";
import type { Snapshot } from "../../index-model";
// Optional Clang JSON AST enrichment. Accept only explicit file changes
// and match declarations by source file, line and unqualified name.
export function attachClangTypes(repo: Snapshot, root: string, text: string) {
	const ast = JSON.parse(text);
	if (ast?.kind !== "TranslationUnitDecl")
		throw Error("Expected Clang translation unit");
	const declarations = new Set([
		"FunctionDecl",
		"CXXMethodDecl",
		"CXXConstructorDecl",
		"CXXDestructorDecl",
	]);
	let file = "",
		attached = 0;
	type Node = {
		kind: string;
		name?: string;
		isImplicit?: boolean;
		loc?: { file?: string; line?: number };
		type?: { qualType?: string };
		inner?: Node[];
	};
	function visit(n: Node) {
		if (n.loc?.file)
			file = relative(root, resolve(root, n.loc.file)).split(sep).join("/");
		const line = n.loc?.line;
		if (
			line &&
			n.name &&
			!n.isImplicit &&
			declarations.has(n.kind) &&
			typeof n.type?.qualType === "string" &&
			Object.hasOwn(repo.analysis, file)
		) {
			const matches = repo.analysis[file].definitions.filter(
				(d) =>
					d.line <= line &&
					d.endLine >= line &&
					d.name.split("::").at(-1) === n.name,
			);
			if (matches.length === 1 && !matches[0].signature) {
				matches[0].signature = n.type.qualType;
				attached++;
			}
		}
		if (Array.isArray(n.inner)) for (const child of n.inner) visit(child);
	}
	visit(ast);
	return attached;
}
