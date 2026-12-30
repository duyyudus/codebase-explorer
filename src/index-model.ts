import type { Site } from "./graph/dependencies";
export type Span = {
	line: number;
	column: number;
	endLine: number;
	endColumn: number;
};
export type Definition = Span & {
	name: string;
	signature?: string;
	kind:
		| "class"
		| "function"
		| "method"
		| "namespace"
		| "struct"
		| "interface"
		| "type"
		| "enum"
		| "union";
};
export type ImportStatement = Span & {
	text: string;
	module?: string;
	system?: boolean;
	names: string[];
};
export type Analysis = {
	sourceHash?: string;
	definitions: Definition[];
	imports: ImportStatement[];
	errors: string[];
	recovery?: string[];
	rawErrors?: number;
};
export interface Analyzer {
	analyze(source: string, path: string): Analysis;
}
export type Issue = {
	external?: boolean;
	ambiguous?: boolean;
	path: string;
	message: string;
	line?: number;
};
export type Snapshot = {
	demo?: boolean;
	buildEntries?: number;
	name: string;
	files: string[];
	sites: Site[];
	issues: Issue[];
	analysis: Record<string, Analysis>;
};
export type ScanProgress = {
	name: string;
	phase: "discover" | "analyze" | "resolve" | "prepare";
	found: number;
	processed: number;
	total: number;
	path?: string;
	started: number;
};
