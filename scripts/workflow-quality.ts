import type { Guide } from "../src/guide";

// One independently selectable workflow per task. A mention in a call list does not count.
// yudus-chat 9a0fe6c and yllama.cpp 5a76ebf81
const targets = {
	chat: [
		"main.py:186",
		"chats.py:1023",
		"chats.py:1085",
		"chats.py:715",
		"chats.py:326",
		"chats.py:365",
		"endpoints.py:245",
		"chats.py:1115",
	],
	native: [
		"examples/simple/simple.cpp:25",
		"tools/server/main.cpp:3",
		"tools/quantize/main.cpp:3",
		"convert_hf_to_gguf.py:192",
		"src/llama.cpp:460",
		"src/llama-context.cpp:4588",
		"tools/tokenize/tokenize.cpp:95",
		"src/llama-sampler.cpp:904",
	],
};
export function quality(guide: Guide, project: string, order: number[]) {
	if (project !== "native" && project !== "chat")
		throw Error("Expected native or chat");
	const list = guide.workflows ?? [];
	const ranks = targets[project].map(
		(t) =>
			order.findIndex((i) => {
				const e = list[i].entry;
				return ("/" + e.path + ":" + e.line).endsWith("/" + t);
			}) + 1,
	);
	return {
		ranks,
		found: ranks.filter(Boolean).length,
		top8: ranks.filter((n) => n > 0 && n <= 8).length,
		first: order.slice(0, 8).map((i) => list[i].title),
	};
}
