import type { Site } from "./graph";

const schema = [
	["api", "routes", "orders cart refunds", "hooks", "stripe stock health"],
	[
		"checkout",
		"services",
		"order pricing returns",
		"domain",
		"basket totals policy",
	],
	[
		"payments",
		"services",
		"charge refund ledger",
		"gateways",
		"client verify errors",
	],
	[
		"inventory",
		"services",
		"reserve release count",
		"storage",
		"items locks queries",
	],
	[
		"workers",
		"tasks",
		"receipt restock retry",
		"events",
		"publish consume topics",
	],
	["shared", "storage", "db cache outbox", "core", "money config logger"],
];
const deps = [
	[6, 7, 35],
	[9, 7, 31],
	[8, 35],
	[16, 14, 27],
	[20, 27],
	[30, 31],
	[9, 7, 12, 18, 27, 30],
	[10, 11, 33],
	[13, 19, 27, 11],
	[10, 21],
	[33],
	[34],
	[15, 14, 33, 27],
	[15, 14, 33],
	[30, 33, 32],
	[16, 17, 34],
	[34],
	[35],
	[21, 22, 27],
	[21, 22, 27],
	[23, 31],
	[23, 30],
	[31, 34],
	[30, 21],
	[14, 35],
	[20, 18],
	[6, 35],
	[29, 32],
	[29, 24, 25, 26],
	[34],
	[34, 35],
	[34],
	[30, 29],
	[],
	[],
	[34],
];

export const files = schema.flatMap(([p, a, b, c, d]) =>
	[
		...b.split(" ").map((f) => [p, a, f]),
		...d.split(" ").map((f) => [p, c, f]),
	].map((parts) => `${parts.join("/")}.py`),
);
export const sites: Site[] = deps.flatMap((targets, i) =>
	targets.map((j, line) => ({ from: files[i], to: files[j], line: line + 1 })),
);
