import { expect, test } from "vitest";
import { boundaries } from "./http";

test("normalize path parameters without guessing between competing handlers", () => {
	const texts = new Map([
		[
			"app.py",
			'api = APIRouter(prefix="/v1")\napi.include_router(items.router)',
		],
		[
			"ui.ts",
			'fetch("/v1/items/${id}", {method:"POST"})\nfetch("/v1/items/${id}")',
		],
	]);
	const route = { path: "items.py", line: 5, label: "POST /items/{item}" };
	const matches = boundaries(texts, [route, { ...route, line: 10 }]);
	expect(matches).toHaveLength(1);
	expect(matches[0].handlers).toHaveLength(2);
});
