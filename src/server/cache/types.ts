import type { Analysis, Snapshot } from "../../index-model";

// A scan reads a stable generation and publishes its complete successor once.
// Entries absent from the new snapshot are removed implicitly.
export interface AnalysisCache {
	readonly warm: boolean;
	close?(): void;
	get(
		path: string,
		hash: string,
	): Analysis | undefined | Promise<Analysis | undefined>;
	publish(snapshot: Snapshot): void | Promise<void>;
}
export interface CacheScope {
	root: string;
	annotations: readonly string[];
	analyzerVersion: number;
}
export type OpenCache = (
	scope: CacheScope,
	previous?: Snapshot,
) => AnalysisCache | Promise<AnalysisCache>;
