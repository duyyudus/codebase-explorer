export type Style =
	| "keyword"
	| "string"
	| "comment"
	| "number"
	| "identifier"
	| "typeName"
	| "callable"
	| "property";
export type SyntaxLines = (
	| [start: number, end: number, style: Style][]
	| null
)[];
export const syntaxLimit = 512 * 1024;
