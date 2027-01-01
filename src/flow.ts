export type Origin = { path: string; symbol: number };
export type Link = {
	confidence: "Resolved" | "Probable" | "Ambiguous" | "Unresolved";
	reason: string;
	target?: { path: string; line: number; name: string; symbol?: number };
};
export type Step = {
	kind: "Call" | "Loop" | "Branch" | "Exit" | "Update" | "Callback";
	name: string;
	line: number;
	column: number;
	source: string;
	input: string;
	output: string;
	guards: { line: number; text: string }[];
	link?: Link;
};
export type Flow = {
	origin: Origin;
	owner: string;
	line: number;
	steps: Step[];
	partial: boolean;
};
