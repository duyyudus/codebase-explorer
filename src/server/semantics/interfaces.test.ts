import { expect, test } from "vitest";
import { extract } from "./extract";
import { interfaces } from "./interfaces";
import { link } from "./link";

test("surface exports and cross-package call evidence without private helpers", async () => {
	const units = await Promise.all([
		extract("lib/a.ts", "export function go(){} function hide(){}"),
		extract("app/b.ts", "import {go} from './a'; go()"),
	]);
	const edges = link(units, [{ from: "app/b.ts", to: "lib/a.ts", line: 1 }]);
	expect(interfaces(units, edges)).toEqual({
		api: [
			{
				path: "lib/a.ts",
				index: 0,
				evidence: ["Explicit export", "Cross-package caller"],
			},
		],
		crossings: [0],
	});
});
