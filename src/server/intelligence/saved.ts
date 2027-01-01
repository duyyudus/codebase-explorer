import type { Location, Overview } from "../../guide";
import type { Snapshot } from "../../index-model";
import { digest } from "../indexing/source";
import { summaryCache } from "./cache";

// Identity for a finished repository overview only. Individual steps retain their own keys.
export function overviewKey(repo: Snapshot) {
	return `guide-v1-${repo.demo ? "demo" : "project"}-${digest(
		JSON.stringify([
			repo.files
				.slice()
				.sort()
				.map((path) => [path, repo.analysis[path]?.sourceHash]),
			repo.sites
				.map((s) =>
					JSON.stringify([s.from, s.to, s.line, s.column, s.inferred]),
				)
				.sort(),
		]),
	)}`;
}
export async function savedOverview(
	root: string,
	repo: Snapshot,
	directory?: string,
) {
	const cache = await summaryCache(root, directory, true);
	if (!cache) return null;
	try {
		const raw = cache.get(overviewKey(repo));
		if (!raw) return null;
		const value: Overview = JSON.parse(raw);
		const valid = (e: { summary: string; citations: Location[] }) =>
			typeof e.summary === "string" &&
			e.summary.length > 0 &&
			e.summary.length <= 1800 &&
			Array.isArray(e.citations) &&
			e.citations.length > 0 &&
			e.citations.length <= 4 &&
			e.citations.every(
				(c) =>
					typeof c.path === "string" &&
					repo.analysis[c.path]?.sourceHash &&
					Number.isInteger(c.line) &&
					c.line > 0 &&
					typeof c.label === "string",
			);
		return typeof value.model === "string" &&
			valid(value) &&
			Array.isArray(value.packages) &&
			value.packages.every((p) => typeof p.name === "string" && valid(p))
			? value
			: null;
	} catch {
		return null;
	} finally {
		cache.close();
	}
}
