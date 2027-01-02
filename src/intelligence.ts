export const budgets = { standard: 48, deep: 192, comprehensive: 480 };
export type Depth = keyof typeof budgets;
export type Understanding = {
	packages: string[];
	eligible: number;
	files: number;
	indexed: number;
	paths: number;
	hops: number;
	functions: number;
	anchors: number;
};
export type Selection = {
	path: string;
	symbol?: number;
	mode?: "direct" | "hierarchy" | "component" | Depth;
};
export type Evidence = {
	path: string;
	line: number;
	text: string;
	kind:
		| "source"
		| "definition"
		| "import"
		| "inferred link"
		| "resolved call"
		| "loop source";
};
export type Context = {
	discovery?: boolean;
	flow?: {
		input: string;
		output: string;
		confidence: string;
		reason?: string;
		callback: boolean;
	};
	synthesis?: boolean;
	subject: string;
	priorInterpretations?: string[];
	evidence: Evidence[];
	sampled: boolean;
};
export type Explanation = {
	summary: string;
	coverage?: Understanding;
	hits?: number;
	total?: number;
	subject?: string;
	children?: Explanation[];
	citations: Evidence[];
	sampled: boolean;
};
// Server messages that mention this get a button that opens the dialog.
export const settingsName = "AI model settings";
