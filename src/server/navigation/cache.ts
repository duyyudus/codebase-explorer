import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { isAbsolute, join, relative, sep } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { Snapshot } from "../../index-model";
import type { ReferenceResult } from "../../symbols";
import { cacheDirectory } from "../cache/sqlite";
import { digest } from "../indexing/source";
import type { Facts } from "./facts";
import type { ReadFacts } from "./query";

function disk(root: string, dir: string) {
	const rel = relative(root, dir);
	if (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`)) return;
	let db: DatabaseSync | undefined;
	try {
		mkdirSync(dir, { recursive: true, mode: 0o700 });
		const sqlite: typeof import("node:sqlite") = createRequire(import.meta.url)(
			"node:sqlite",
		);
		db = new sqlite.DatabaseSync(
			join(dir, `${digest(root)}.navigation.sqlite`),
		);
		db.exec(
			"PRAGMA trusted_schema=OFF; CREATE TABLE IF NOT EXISTS entries (id INTEGER PRIMARY KEY, key TEXT UNIQUE, version TEXT, data TEXT, checksum TEXT)",
		);
		return db;
	} catch {
		db?.close();
	}
}

export function navigationCache(
	root: string,
	enabled = true,
	dir = cacheDirectory(),
) {
	const recent = new Map<
		string,
		{ version: string; data: Facts | ReferenceResult }
	>();
	let db: DatabaseSync | undefined,
		opened = false;
	function database() {
		if (!opened && enabled && process.env.EXPLORER_CACHE !== "off")
			db = disk(root, dir);
		opened = true;
		return db;
	}
	function get<T>(key: string, version: string): T | undefined {
		const entry = recent.get(key);
		if (entry?.version === version) return entry.data as T;
		try {
			const row = database()
				?.prepare("SELECT data,checksum FROM entries WHERE key=? AND version=?")
				.get(key, version);
			if (typeof row?.data === "string" && digest(row.data) === row.checksum)
				return JSON.parse(row.data);
		} catch {
			/* Cache miss */
		}
	}
	function put(key: string, version: string, data: Facts | ReferenceResult) {
		if (!("items" in data) || data.items.length < 12000) {
			recent.set(key, { version, data });
			if (recent.size > 24) recent.delete(recent.keys().next().value ?? "");
		}
		try {
			const store = database();
			if (!store) return;
			const text = JSON.stringify(data);
			if (text.length > 2000000) return;
			store
				.prepare(
					"INSERT OR REPLACE INTO entries(key,version,data,checksum) VALUES(?,?,?,?)",
				)
				.run(key, version, text, digest(text));
			store.exec(
				"DELETE FROM entries WHERE id <= (SELECT max(id)-256 FROM entries)",
			);
		} catch {
			/* Disk storage is optional. */
		}
	}
	let previous: WeakRef<Snapshot> | undefined;
	let revision = "";
	return {
		wrap(repo: Snapshot, read: ReadFacts): ReadFacts {
			return async (path, text) => {
				const hash = repo.analysis[path]?.sourceHash;
				if (!hash) return;
				const key = `facts/${path}`,
					version = `3/${hash}/${repo.analysis[path].recovery?.join()}`;
				const hit = get<Facts>(key, version);
				if (hit) return hit;
				const data = await read(path, text);
				if (data) put(key, version, data);
				return data;
			};
		},
		async lookup(
			repo: Snapshot,
			params: unknown,
			run: () => Promise<ReferenceResult>,
			stop: () => boolean,
		) {
			if (previous?.deref() !== repo) {
				previous = new WeakRef(repo);
				revision = digest(
					JSON.stringify([
						3,
						Object.entries(repo.analysis).map(([p, a]) => [
							p,
							a.sourceHash,
							a.recovery,
							a.definitions,
						]),
						repo.sites,
					]),
				);
			}
			const version = revision;
			const key = `refs/${JSON.stringify(params)}`;
			const hit = get<ReferenceResult>(key, version);
			if (hit) return hit;
			const data = await run();
			if (!stop() && !data.skipped) put(key, version, data);
			return data;
		},
		close() {
			db?.close();
			db = undefined;
			recent.clear();
			previous = undefined;
			opened = true;
		},
	};
}
