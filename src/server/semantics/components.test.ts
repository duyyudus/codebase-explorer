import { expect, test } from "vitest";
import { components } from "./components";

test("groups across folders without merging unrelated consumers of a hub", () => {
	const sites = Array.from({ length: 60 }, (_, i) => ({
		from: `src/${i}`,
		to: "api/shared.h",
		line: 1,
	}));
	sites.push({ from: "src/0", to: "detail/impl", line: 2 });
	expect(components(sites, [])).toEqual([
		{ files: ["detail/impl", "src/0"], anchor: "detail/impl", weight: 1 },
	]);
	expect(components(sites.reverse(), [])).toEqual(
		components([...sites].reverse(), []),
	);
});
