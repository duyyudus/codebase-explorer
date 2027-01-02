// node --import tsx scripts/purpose-benchmark.ts PUBLIC_ROOT GUIDE_PREFIX PLAN_PREFIX [--live [--votes]] [REPO...]
// --live shares only the normal curation payload with the configured endpoint.
// Snapshots for local projects must be named chat and native.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Guide, PickedWorkflow } from "../src/guide";
import { combinePicks } from "../src/server/discovery/combined";
import { curate, shortlist } from "../src/server/discovery/curate";
import { rank } from "../src/server/discovery/ranking";
import { client } from "../src/server/intelligence/client";
import { configured } from "../src/server/intelligence/settings";
import applicationHoldout from "./application-holdout.json";
import combinedProjects from "./combined-projects.json";
import discoveryHoldout from "./discovery-holdout.json";
import evidenceHoldout from "./evidence-holdout.json";
import exportHoldout from "./export-holdout.json";
import fusionHoldout from "./fusion-holdout.json";
import selectionHoldout from "./selection-holdout.json";
import shortlistHoldout from "./shortlist-holdout.json";
import { existing, validation } from "./workflow-projects";
import { quality } from "./workflow-quality";

const live = process.argv.includes("--live");
// Costs three requests per repository. Saved plans contain the merged answer.
const votes = process.argv.includes("--votes") ? 3 : 1;
const [root, input, output, ...only] = process.argv
	.slice(2)
	.filter((arg) => arg !== "--live" && arg !== "--votes");
if (!root || !input || !output)
	throw Error(
		"Expected PUBLIC_ROOT GUIDE_PREFIX PLAN_PREFIX [--live [--votes]] [REPO...]",
	);
// The first two sets exposed the launcher problem and are no longer independent.
// The third was labeled after freezing the final ranking rule.
const fresh = [...fusionHoldout, ...evidenceHoldout, ...applicationHoldout];
// Discovery sets: the first led to star imports and resource decorators. The
// second was labeled after freezing that code, the third before its scan to
// test grouped prompts for large catalogs. The fourth was labeled before its
// scan to test how the model chooses.
const discovery = [
	...discoveryHoldout,
	...exportHoldout,
	...shortlistHoldout,
	...selectionHoldout,
];
const config = configured(process.env, "default"),
	api = client(config),
	signal = new AbortController().signal;
const model = live ? (await api.models(signal))[0] : undefined;
// Private projects stay on this computer.
const remote = !["localhost", "127.0.0.1", "[::1]"].includes(
	new URL(config.url).hostname,
);
const locals = [
	{ repo: "local/chat", revision: "", goals: [] },
	{ repo: "local/native", revision: "", goals: [] },
];
for (const project of [
	...existing,
	...locals,
	...validation,
	...combinedProjects,
	...fresh,
	...discovery,
]) {
	const { repo, revision, goals } = project;
	// Two checkouts would otherwise share a directory name with another project.
	const name =
			"name" in project && typeof project.name === "string"
				? project.name
				: repo.split("/")[1],
		workspace = resolve(root, name);
	if (only.length && !only.includes(name)) continue;
	if (live && remote && repo.startsWith("local/")) continue;
	if (revision) {
		const git = (...args: string[]) =>
			execFileSync("git", args, { cwd: workspace, encoding: "utf8" }).trim();
		if (git("rev-parse", "HEAD") !== revision || git("status", "--porcelain"))
			throw Error("Expected clean " + repo + " at " + revision);
	}
	const g: Guide = JSON.parse(readFileSync(input + name + ".json", "utf8"));
	const list = g.workflows ?? [];
	g.recommendations = rank(g);
	const { ids } = shortlist(g);
	const file = output + name + ".json";
	let plan: {
		picks: PickedWorkflow[];
		ms?: number;
		model?: string;
		count: number;
	};
	if (model && ids.size) {
		const start = performance.now();
		plan = {
			...(await curate(workspace, g, api, config.url, model, signal, {
				refresh: true,
				votes,
			})),
			model,
			ms: Math.round(performance.now() - start),
		};
		writeFileSync(file, JSON.stringify(plan));
	} else
		plan = ids.size
			? JSON.parse(readFileSync(file, "utf8"))
			: { count: 0, picks: [] };
	const offered = new Set(ids.values());
	if (plan.count !== ids.size || plan.picks.some((p) => !offered.has(p.index)))
		throw Error("Plan/catalog mismatch for " + name);
	function ranks(order: number[]) {
		if (!goals.length) return quality(g, name, order).ranks;
		return goals.map(
			(t) =>
				order.findIndex((i) => {
					const e = list[i].entry;
					return t === e.path || t === e.path + ":" + e.line;
				}) + 1,
		);
	}
	const baseline = ranks(g.recommendations.map((p) => p.index)),
		ai = ranks(plan.picks.map((p) => p.index));
	console.log(
		JSON.stringify({
			name,
			validation: validation.includes(project),
			combinedValidation: combinedProjects.includes(project),
			fresh: fresh.includes(project),
			discovery: discovery.includes(project),
			combined: ranks(
				combinePicks(list, g.recommendations ?? [], plan.picks).map(
					(p) => p.index,
				),
			),
			found: ranks(list.map((_, i) => i)).filter(Boolean).length,
			offered: ranks([...offered]).filter(Boolean).length,
			count: ids.size,
			ms: plan.ms,
			model: plan.model,
			baseline,
			ai,
		}),
	);
}
