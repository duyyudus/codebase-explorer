import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Guide } from "../src/guide";
import { localCache } from "../src/server/cache/sqlite";
import { markRouteTopics } from "../src/server/discovery/overview-resources";
import { markPurpose } from "../src/server/discovery/purpose";
import { rank } from "../src/server/discovery/ranking";
import { describeResources } from "../src/server/discovery/resources";
import { buildGuide } from "../src/server/guide";
import { indexRepository } from "../src/server/indexer";
import combinedProjects from "./combined-projects.json";
import { existing, validation } from "./workflow-projects";

function evaluate(g: Guide, goals: string[]) {
	const workflows = g.workflows ?? [];
	const cards = (g.recommendations ?? []).slice(0, 8);
	const picks = cards.map((p) => workflows[p.index]);
	const alternatives = cards
		.flatMap((p) => p.alternatives ?? [])
		.map((i) => workflows[i]);
	let reachable = 0;
	const ranks = goals.map((goal) => {
		const matches = (w: (typeof workflows)[number]) =>
			goal === w.entry.path || goal === w.entry.path + ":" + w.entry.line;
		if (picks.some(matches) || alternatives.some(matches)) reachable++;
		return workflows.some(matches) ? picks.findIndex(matches) + 1 : null;
	});
	return {
		count: workflows.length,
		resources: new Set(
			picks.flatMap((w) => (w.resource ? [w.resource.key] : [])),
		).size,
		mounted: workflows.filter((w) => w.entry.routePaths?.length).length,
		files: new Set(picks.map((w) => w.entry.path)).size,
		titles: new Set(picks.map((w) => w.title)).size,
		capabilities: new Set(picks.map((w) => w.capability)).size,
		externalEntries: picks.filter((w) => !w.internal).length,
		found: ranks.filter((r) => r !== null).length,
		hits: ranks.filter(Boolean).length,
		reachable,
		alternatives: alternatives.length,
		ranks,
	};
}
for (const { repo, revision, goals } of [
	...existing,
	...validation,
	...combinedProjects,
]) {
	const name = repo.split("/")[1];
	const root = resolve(process.argv[2] ?? ".benchmarks/public", name);
	const git = (...args: string[]) =>
		execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
	if (git("rev-parse", "HEAD") !== revision || git("status", "--porcelain"))
		throw Error("Expected clean " + repo + " at " + revision);
	const snapshot = (prefix: string): Guide =>
		JSON.parse(readFileSync(prefix + name + ".json", "utf8"));
	const g = process.argv[3]
		? snapshot(process.argv[3])
		: await buildGuide(
				root,
				await indexRepository(root, [], { openCache: localCache() }),
			);
	const prior = process.argv[4] ? snapshot(process.argv[4]) : undefined;
	if (process.argv[3]) {
		const readme = ["README.md", "README.rst"]
			.map((name) => resolve(root, name))
			.find((path) => existsSync(path));
		const overview = readme ? readFileSync(readme, "utf8").slice(0, 64000) : "";
		markRouteTopics(g, overview);
		markPurpose(g, overview);
		describeResources(g.workflows ?? [], overview);
		g.recommendations = rank(g);
	}
	const current = evaluate(g, goals);
	if (prior) {
		const ids = new Set(
			prior.workflows?.map((w) => w.entry.path + ":" + w.entry.line),
		);
		const common = {
			...g,
			workflows: g.workflows?.filter((w) =>
				ids.has(w.entry.path + ":" + w.entry.line),
			),
		};
		common.recommendations = rank(common);
		console.log(
			name,
			JSON.stringify([
				evaluate(prior, goals),
				evaluate(common, goals),
				current,
			]),
		);
	} else console.log(name, current);
}
