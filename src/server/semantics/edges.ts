import type { SymbolInfo } from "./definitions";
export type Category = "internal" | "external" | "macro" | "unknown";
export type Ref = { path: string; index: number };
export type Match = Ref & { symbol: SymbolInfo };
export type Edge = Resolution & {
	path: string;
	call: number;
	category: Category;
};
export type Resolution = {
	confidence: "Resolved" | "Probable" | "Ambiguous" | "Unresolved";
	reason: string;
	target?: Ref;
};
