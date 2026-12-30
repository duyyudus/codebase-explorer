import { createHash } from "node:crypto";
import { lstat, readFile, realpath } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";
import type { Snapshot } from "../../index-model";
export async function readText(root: string, path: string, max: number) {
	const full = join(root, path);
	const info = await lstat(full);
	const rel = relative(root, await realpath(full));
	if (
		!info.isFile() ||
		isAbsolute(rel) ||
		rel === ".." ||
		rel.startsWith(`..${sep}`)
	)
		throw Error("Unsafe path");
	if (info.size > max * 1024 * 1024) throw Error(`Larger than ${max} MiB`);
	return new TextDecoder("utf-8", { fatal: true }).decode(await readFile(full));
}

export function digest(source: string) {
	return createHash("sha256").update(source).digest("hex");
}
export async function sourceAt(
	root: string,
	snapshot: Snapshot | undefined,
	path: unknown,
	hash: unknown,
	max = 8,
) {
	if (
		!snapshot ||
		typeof path !== "string" ||
		!Object.hasOwn(snapshot.analysis, path)
	)
		return { status: 404 };
	if (typeof hash === "string" && snapshot.analysis[path].sourceHash === hash) {
		try {
			const source = await readText(root, path, max);
			if (digest(source) === hash) return { status: 200, source };
		} catch {
			/* Removed or no longer readable since indexing. */
		}
	}
	return { status: 409 };
}
