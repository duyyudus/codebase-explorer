import { posix } from "node:path";
import ts from "typescript";
import { language } from "../../coverage";
import type {
	Analysis,
	Analyzer,
	Definition,
	Snapshot,
} from "../../index-model";

export const scripts: Analyzer = {
	analyze(source, path) {
		const file = ts.createSourceFile(
			path,
			source,
			ts.ScriptTarget.Latest,
			true,
		);
		const result: Analysis = { definitions: [], imports: [], errors: [] };
		function span(n: ts.Node) {
			const start = file.getLineAndCharacterOfPosition(n.getStart(file));
			const end = file.getLineAndCharacterOfPosition(n.getEnd());
			return {
				line: start.line + 1,
				column: start.character + 1,
				endLine: end.line + 1,
				endColumn: end.character + 1,
			};
		}
		function visit(n: ts.Node) {
			function define(kind: Definition["kind"], name?: ts.Node) {
				if (name)
					result.definitions.push({
						...span(n),
						kind,
						name: name.getText(file),
					});
			}
			if (ts.isFunctionDeclaration(n)) define("function", n.name);
			else if (ts.isClassDeclaration(n)) define("class", n.name);
			else if (ts.isInterfaceDeclaration(n)) define("interface", n.name);
			else if (ts.isTypeAliasDeclaration(n)) define("type", n.name);
			else if (ts.isEnumDeclaration(n)) define("enum", n.name);
			else if (ts.isMethodDeclaration(n) || ts.isMethodSignature(n))
				define("method", n.name);
			else if (ts.isVariableDeclaration(n) && n.initializer) {
				if (
					ts.isArrowFunction(n.initializer) ||
					ts.isFunctionExpression(n.initializer)
				)
					define("function", n.name);
				else if (ts.isClassExpression(n.initializer)) define("class", n.name);
			}
			let spec: ts.Node | undefined;
			if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n))
				spec = n.moduleSpecifier;
			else if (
				ts.isImportEqualsDeclaration(n) &&
				ts.isExternalModuleReference(n.moduleReference)
			)
				spec = n.moduleReference.expression;
			else if (
				ts.isCallExpression(n) &&
				(n.expression.kind === ts.SyntaxKind.ImportKeyword ||
					(ts.isIdentifier(n.expression) && n.expression.text === "require"))
			)
				spec = n.arguments[0];
			else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument))
				spec = n.argument.literal;
			if (spec)
				result.imports.push({
					...span(n),
					text: n.getText(file),
					module: ts.isStringLiteralLike(spec) ? spec.text : undefined,
					names: [],
				});
			ts.forEachChild(n, visit);
		}
		visit(file);
		const program = ts.createProgram(
			[path],
			{ noLib: true, noResolve: true, allowJs: true, jsx: ts.JsxEmit.Preserve },
			{
				getSourceFile: (name) => (name === path ? file : undefined),
				fileExists: (name) => name === path,
				readFile: (name) => (name === path ? source : undefined),
				getCurrentDirectory: () => "",
				getCanonicalFileName: (s) => s,
				useCaseSensitiveFileNames: () => true,
				getNewLine: () => String.fromCharCode(10),
				getDefaultLibFileName: () => "",
				writeFile: () => {},
			},
		);
		for (const d of program.getSyntacticDiagnostics(file))
			result.errors.push(
				`Line ${file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1} · ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`,
			);
		return result;
	},
};

// TypeScript can only see files discovered by the scanner. Never load plugins or run project code.
export function resolveScripts(repo: Snapshot, configs: Map<string, string>) {
	const files = new Set(repo.files);
	const host: ts.ModuleResolutionHost = {
		fileExists: (p) => files.has(p.slice(1)) && p.startsWith("/"),
		readFile: (p) => configs.get(p.slice(1)),
	};
	const defaults: ts.CompilerOptions = {
		allowJs: true,
		moduleResolution: ts.ModuleResolutionKind.Bundler,
		resolveJsonModule: true,
	};
	const options = new Map<string, ts.CompilerOptions>();
	for (const [name] of configs) {
		if (!/(^|\/)(ts|js)config\.json$/.test(name)) continue;
		const path = `/${name}`;
		try {
			const parsed = ts.getParsedCommandLineOfConfigFile(
				path,
				{},
				{
					...host,
					useCaseSensitiveFileNames: true,
					getCurrentDirectory: () => "/",
					readDirectory: () => [],
					onUnRecoverableConfigFileDiagnostic: () => {
						throw Error("Invalid config");
					},
				},
			);
			if (!parsed) throw Error("Invalid config");
			for (const d of parsed.errors)
				if (d.code !== 18003)
					repo.issues.push({
						path: name,
						message: ts.flattenDiagnosticMessageText(d.messageText, " "),
					});
			options.set(path, { ...defaults, ...parsed.options });
		} catch {
			repo.issues.push({
				path: name,
				message: "Could not read compiler options",
			});
		}
	}
	function settings(path: string) {
		let dir = posix.dirname(`/${path}`);
		while (true) {
			for (const config of ["tsconfig.json", "jsconfig.json"]) {
				const match = options.get(posix.join(dir, config));
				if (match) return match;
			}
			if (dir === "/") return defaults;
			dir = posix.dirname(dir);
		}
	}

	for (const [from, data] of Object.entries(repo.analysis)) {
		if (!isScript(from)) continue;
		const opts = settings(from);
		for (const stmt of data.imports) {
			const spec = stmt.module;
			const target = spec
				? ts.resolveModuleName(spec, `/${from}`, opts, host).resolvedModule
						?.resolvedFileName
				: undefined;
			const direct = spec?.startsWith(".")
				? posix.join(posix.dirname(from), spec)
				: undefined;
			const local = target?.startsWith("/") ? target.slice(1) : direct;
			if (local && files.has(local))
				repo.sites.push({
					from,
					to: local,
					line: stmt.line,
					column: stmt.column,
					text: stmt.text,
				});
			else
				repo.issues.push({
					path: from,
					line: stmt.line,
					external: !!spec && !spec.startsWith("."),
					message: spec
						? `Unresolved import · ${spec}`
						: `Computed import · ${stmt.text}`,
				});
		}
	}
}
export function isScript(path: string) {
	const lang = language(path);
	return lang === "JavaScript" || lang === "TypeScript";
}
