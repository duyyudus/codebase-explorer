import type { Snapshot } from "../../index-model";
import type { OpenCache } from "./types";

// Keep compatibility metadata private and release it with the snapshot.
const keys = new WeakMap<Snapshot, string>();
export const memoryCache: OpenCache = (
	{ root, annotations, analyzerVersion },
	previous,
) => {
	const key = JSON.stringify([root, annotations, analyzerVersion]);
	const entries =
		previous && keys.get(previous) === key ? previous.analysis : undefined;
	return {
		warm: !!entries,
		get(path, hash) {
			const entry = entries?.[path];
			return entry?.sourceHash === hash ? entry : undefined;
		},
		publish(snapshot) {
			keys.set(snapshot, key);
		},
	};
};
