import { expect, test } from "vitest";
import { native } from "./native";
import { literalIncludes, normalize } from "./recovery";

test("directive fallback preserves coordinates and ignores comments and strings", () => {
	const source = [
		"/*",
		'#include "fake1.h"',
		"*/",
		'const char* r=R"cpp(',
		"#include <fake2.h>",
		')cpp";',
		'// #include "fake3.h"',
		'  # include "real.h"',
		"#include <vector>",
	].join("\r\n");
	expect(
		literalIncludes(source).map((i) => [i.module, i.line, i.column]),
	).toEqual([
		["real.h", 8, 3],
		["vector", 9, 1],
	]);
});
test("normalization preserves offsets, string literals and preprocessor definitions", () => {
	const src =
		'#define X_API __declspec(dllexport)\nX_API int f(int* X_RESTRICT p);\nconst char* str="X_RESTRICT";';
	const cleaned = normalize(src, false, new Set());
	expect(cleaned.length).toBe(src.length);
	expect(cleaned.split("\n")[0]).toBe(src.split("\n")[0]);
	expect(cleaned).toContain('"X_RESTRICT"');
	expect(native.analyze(src, "test.h").definitions[0]).toMatchObject({
		name: "f",
		line: 2,
	});
});
