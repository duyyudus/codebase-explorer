export type Selection = {
	path: string;
	symbol?: number;
	mode?: "direct" | "hierarchy" | "component";
};
export type Evidence = {
	path: string;
	line: number;
	text: string;
	kind: "source" | "definition" | "import" | "inferred link" | "resolved call";
};
export type Context = {
	subject: string;
	priorInterpretations?: string[];
	evidence: Evidence[];
	sampled: boolean;
};
export type Explanation = {
	summary: string;
	hits?: number;
	total?: number;
	subject?: string;
	children?: Explanation[];
	citations: Evidence[];
	sampled: boolean;
};
