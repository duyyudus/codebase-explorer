import type { Guide } from "../../guide";
import type { Snapshot } from "../../index-model";
import type { Context, Selection } from "../../intelligence";
import { sourceAt } from "../indexing/source";
import { ModelError } from "../intelligence/client";
export async function workflowContext(
	root: string,
	repo: Snapshot,
	guide: Guide,
	selection: Selection,
	index: number,
) {
	const workflow = guide.workflows?.[index];
	if (
		!Number.isInteger(index) ||
		!workflow ||
		selection.path !== workflow.entry.path ||
		selection.symbol === undefined ||
		repo.analysis[selection.path]?.definitions[selection.symbol]?.line !==
			workflow.entry.line
	)
		throw new ModelError("Choose a current workflow.");
	const data: Context = {
		discovery: true,
		subject: workflow.title + " · " + workflow.reason,
		sampled: true,
		evidence: [],
	};
	const sources = new Map<string, string[]>();
	for (const step of workflow.steps) {
		for (const site of step.via ? [step.via, step] : [step]) {
			const { path, line } = site;
			let lines = sources.get(path);
			if (!lines) {
				const { source } = await sourceAt(
					root,
					repo,
					path,
					repo.analysis[path]?.sourceHash,
				);
				if (!source)
					throw new ModelError("Refresh before sharing this workflow.");
				lines = source.split(/\r?\n/);
				sources.set(path, lines);
			}
			if (data.evidence.some((e) => e.path === path && e.line === line))
				continue;
			const text = lines[line - 1]?.trim();
			if (!text) continue;
			data.evidence.push({
				path,
				line,
				kind: "source",
				text: [guide.roles?.[path], site.label, text]
					.filter(Boolean)
					.join(" · ")
					.slice(0, 320),
			});
			if (Buffer.byteLength(JSON.stringify(data)) > 9000) data.evidence.pop();
		}
	}
	return data;
}
