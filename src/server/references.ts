import type { Snapshot } from "../index-model";
import { codeOnly, family, identifier, type ReferenceResult } from "../symbols";
import { sourceAt } from "./indexing/source";

export async function references(
	root: string,
	repo: Snapshot,
	path: string,
	name: string,
	max: number | undefined,
	stop: () => boolean,
) {
	const result: ReferenceResult = { hits: [], skipped: 0, truncated: false };
	const files = Object.keys(repo.analysis).filter(
		(p) => family(p) === family(path) && repo.analysis[p].sourceHash,
	);
	const limit = 500;
	for (let i = 0; i < files.length; i += 8) {
		if (stop()) break;
		const batch = await Promise.all(
			files.slice(i, i + 8).map(async (file) => {
				const analysis = repo.analysis[file];
				const { source } = await sourceAt(
					root,
					repo,
					file,
					analysis.sourceHash,
					max,
				);
				return { file, analysis, source };
			}),
		);
		for (const { file, analysis, source } of batch) {
			if (source === undefined) {
				result.skipped++;
				continue;
			}
			if (!source.includes(name)) continue;
			const declarations = new Set(
				analysis.definitions
					.filter((d) => d.name.split(/::|\./).at(-1) === name)
					.map((d) => d.line),
			);
			const lines = codeOnly(source, file).split("\n");
			for (const [index, line] of lines.entries()) {
				if (!line.includes(name)) continue;
				let skip = declarations.has(index + 1);
				for (const token of line.matchAll(identifier)) {
					if (token[0] !== name) continue;
					if (skip) {
						skip = false;
						continue;
					}
					if (result.hits.length === limit) {
						result.truncated = true;
						return result;
					}
					result.hits.push({ path: file, line: index + 1 });
					break;
				}
			}
		}
	}
	return result;
}
