import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { language } from "../src/coverage";
import { indexRepository } from "../src/server/indexer";

const [, , root, output, baseline] = process.argv;
if (!root || !output)
	throw Error("Usage: pnpm benchmark <root> <output.json> [baseline.json]");
const start = performance.now();
const r = await indexRepository(root);
const seconds = (performance.now() - start) / 1000;
const rows = r.files
	.filter((p) => language(p))
	.map((path) => {
		const a = r.analysis[path];
		return {
			path,
			lang: language(path),
			errors: a?.errors.length ?? -1,
			defs: a?.definitions.length ?? 0,
			imports: a?.imports.length ?? 0,
			recovered: a?.recovery ?? [],
			hash: createHash("sha256")
				.update(JSON.stringify(a) ?? "")
				.digest("hex"),
		};
	});
const paths = new Set(rows.map((x) => x.path));
function stats(all: typeof rows) {
	const totals = (list: typeof rows) => ({
		files: list.length,
		clean: list.filter((x) => !x.errors).length,
		partial: list.filter((x) => x.errors > 0).length,
		emptyPartial: list.filter((x) => x.errors > 0 && !x.defs && !x.imports)
			.length,
		skipped: list.filter((x) => x.errors < 0).length,
		diagnostics: list.reduce((n, x) => n + Math.max(0, x.errors), 0),
		imports: list.reduce((n, x) => n + x.imports, 0),
		definitions: list.reduce((n, x) => n + x.defs, 0),
	});
	console.log(totals(all));
}
const edges = r.sites.map((s) => [s.from, s.line, s.column, s.to].join("|"));
const inferred = r.sites.filter((s) => s.inferred).map((s) => s.from);
console.log({
	files: r.files.length,
	seconds,
	edges: edges.length,
	inferred: inferred.length,
	buildEntries: r.buildEntries,
	ambiguous: r.issues.filter((i) => i.ambiguous).length,
});
stats(rows);
const hash = createHash("sha256").update(JSON.stringify(r.files)).digest("hex");
writeFileSync(
	output,
	JSON.stringify({
		hash,
		seconds,
		rows,
		edges,
		inferred,
		buildEntries: r.buildEntries,
	}),
);
if (baseline) {
	const old = JSON.parse(readFileSync(baseline, "utf8"));
	const prev = new Map<string, (typeof rows)[number]>(
		old.rows.map((x: (typeof rows)[number]) => [x.path, x]),
	);
	if (hash !== old.hash || [...prev.keys()].some((k) => !paths.has(k)))
		throw Error("File inventory changed");
	const matched = rows.filter((x) => prev.has(x.path));
	const added = rows.filter((x) => !prev.has(x.path));
	const empty = matched.filter((x) => {
		const b = prev.get(x.path);
		return b && b.errors > 0 && !b.defs && !b.imports;
	});
	const newEdges = new Set(edges);
	console.log("Original cohort");
	stats(matched);
	console.log("New extensions");
	stats(added);
	console.log("Previously empty");
	stats(empty);
	console.log({
		matchedInferred: inferred.filter((p) => prev.has(p)).length,
		changedScripts: matched.filter(
			(x) =>
				["Python", "JavaScript", "TypeScript"].includes(x.lang ?? "") &&
				x.hash !== prev.get(x.path)?.hash,
		).length,
		lostClean: matched.filter((x) => !prev.get(x.path)?.errors && x.errors)
			.length,
		fewerImports: matched.filter(
			(x) => x.imports < (prev.get(x.path)?.imports ?? 0),
		).length,
		oldEdgesLost: old.edges.filter((e: string) => !newEdges.has(e)).length,
		matchedEdges: edges.filter((e) => prev.has(e.split("|")[0])).length,
	});
}
