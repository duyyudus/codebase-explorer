import { realpath } from "node:fs/promises";
import type { Snapshot } from "../../index-model";
import { sourceAt } from "../indexing/source";
import { cache } from "./cache";
import { components } from "./components";
import { callCoverage } from "./coverage";
import { extract, type Unit } from "./extract";
import { interfaces } from "./interfaces";
import { link } from "./link";
import { manifests } from "./targets";

export async function semantics(
	input: string,
	repo: Snapshot,
	directory?: string,
) {
	const root = await realpath(input);
	const db = await cache(root, directory);
	const units: Unit[] = [],
		skipped: string[] = [];
	const partial = new Set<string>();
	const changed = new Map<Unit, string>();
	const start = performance.now();
	let persisted = false;
	try {
		for (const path of Object.keys(repo.analysis).sort()) {
			const { sourceHash, recovery, errors } = repo.analysis[path];
			if (!sourceHash) {
				skipped.push(path);
				continue;
			}
			if (errors.length) partial.add(path);
			const version = JSON.stringify([9, sourceHash, recovery]);
			const hit = db?.get(path, version);
			if (hit) {
				units.push(hit);
				continue;
			}
			const { source } = await sourceAt(root, repo, path, sourceHash);
			if (source === undefined) {
				skipped.push(path);
				continue;
			}
			try {
				const unit = await extract(path, source, recovery);
				changed.set(unit, version);
				units.push(unit);
			} catch {
				skipped.push(path);
			}
		}
		persisted = db?.save(changed, new Set(units.map((u) => u.path))) ?? false;
	} finally {
		db?.close();
	}
	const build = await manifests(root, repo.files);
	const ready = performance.now();
	const edges = link(units, repo.sites, partial, repo.analysis);
	const result = {
		units,
		skipped,
		partial: [...partial],
		build,
		edges,
		callCoverage: callCoverage(units, edges),
		...interfaces(units, edges),
		components: components(repo.sites, edges),
	};
	return {
		...result,
		stats: {
			parsed: changed.size,
			hits: units.length - changed.size,
			persisted,
			extractMs: Math.round(ready - start),
			linkMs: Math.round(performance.now() - ready),
		},
	};
}
export type SemanticGraph = Awaited<ReturnType<typeof semantics>>;
