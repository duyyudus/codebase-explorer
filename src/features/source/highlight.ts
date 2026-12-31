import { family, identifier } from "../../symbols";

function words(list: string) {
	return new Set(list.split(" "));
}
const keywords = {
	python: words(
		"False None True and as assert async await break case class continue def del elif else except finally for from global if import in is lambda match nonlocal not or pass raise return try while with yield",
	),
	web: words(
		"abstract any as async await boolean break case catch class const continue declare default delete do else enum export extends false finally for from function get if implements import in instanceof interface keyof let namespace new null number of private protected public readonly return satisfies set static string super switch this throw true try type typeof undefined unknown var void while yield",
	),
	native: words(
		"alignas alignof auto bool break case catch char class const constexpr consteval constinit continue decltype default delete do double else enum explicit extern false final float for friend goto if inline int long mutable namespace new noexcept nullptr operator override private protected public register return short signed sizeof static static_assert static_cast struct switch template this throw true try typedef typename union unsigned using virtual void volatile while __global__ __device__ __host__",
	),
};

// Mask markers each occupy one UTF-16 code unit, including inside multiline tokens.
const tokens = new RegExp(
	[
		/\uE000+|\uE001+/,
		identifier,
		/0[xX][\da-fA-F]+|0[bB][01]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/,
	]
		.map((r) => r.source)
		.join("|"),
	"gu",
);
export function* highlight(code: string, path: string) {
	const reserved = keywords[family(path)];
	for (const m of code.matchAll(tokens)) {
		const text = m[0];
		const kind = text.startsWith("\uE000")
			? "comment"
			: text.startsWith("\uE001")
				? "string"
				: reserved.has(text)
					? "keyword"
					: /^\d/.test(text)
						? "number"
						: "identifier";
		yield { kind, text, index: m.index };
	}
}
