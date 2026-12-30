import { attachClangTypes } from "../analyzers/clang";
import { compilePaths } from "../analyzers/compile-db";
import { resolveHeaders } from "../analyzers/native";
import { resolveImports } from "../analyzers/python";
import { resolveScripts } from "../analyzers/scripts";
import type { Context } from "./context";
export async function resolveDependencies(
	{ root, repo, configs, options, read }: Context,
	includeDirs: string[],
) {
	resolveImports(repo);
	resolveScripts(repo, configs);
	let commands = new Map<string, string[]>();
	for (const name of options.database
		? [options.database]
		: ["compile_commands.json", "build/compile_commands.json"]) {
		try {
			commands = compilePaths(root, name, await read(name, 64), repo.issues);
			repo.buildEntries = commands.size;
			break;
		} catch (e) {
			if (
				options.database ||
				!(e instanceof Error && "code" in e && e.code === "ENOENT")
			)
				repo.issues.push({
					path: name,
					message: "Cannot read compilation database",
				});
		}
	}
	resolveHeaders(repo, includeDirs, commands);
	if (options.clangAst) {
		try {
			const attached = attachClangTypes(
				repo,
				root,
				await read(options.clangAst, 128),
			);
			if (!attached)
				repo.issues.push({
					path: options.clangAst,
					message: "No matching Clang declarations",
				});
		} catch {
			repo.issues.push({
				path: options.clangAst,
				message: "Cannot read Clang JSON AST",
			});
		}
	}
}
