export type Confidence =
	"Resolved" | "Probable" | "Ambiguous" | "Unresolved" | "Textual";
export type Location = { path: string; line: number; column: number };
export type Candidate = Location & {
	id: string;
	kind: string;
	name: string;
	owner?: string;
	arity?: number;
};
export type Resolution = {
	confidence: Confidence;
	matches: Candidate[];
	reason: string;
};
