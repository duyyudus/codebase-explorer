import type { Analyzer, ScanProgress, Snapshot } from "../../index-model";
import type { PassTiming } from "../analyzers/native";
import type { OpenCache } from "../cache/types";
export type IndexOptions = {
	onIgnoreRules?: (ignored: (path: string) => boolean) => void;
	onProgress?: (progress: ScanProgress) => void;
	maxMiB?: number;
	workers?: number;
	parallelRecovery?: boolean;
	onPass?: (event: PassTiming) => void;
	onTask?: (event: {
		reused: boolean;
		lane: number;
		path: string;
		start: number;
		ready: number;
		finish: number;
		size: number;
	}) => void;
	previous?: Snapshot;
	// Only supplied by an uninterrupted watcher for unambiguous content edits.
	changedPaths?: ReadonlySet<string>;
	openCache?: OpenCache;
	annotations?: string[];
	database?: string;
	clangAst?: string;
};
export type Context = {
	root: string;
	repo: Snapshot;
	queue: { path: string; analyzer: Analyzer }[];
	configs: Map<string, string>;
	options: IndexOptions;
	read: (path: string, max?: number) => Promise<string>;
	report: (
		phase: ScanProgress["phase"],
		processed?: number,
		path?: string,
	) => void;
};
