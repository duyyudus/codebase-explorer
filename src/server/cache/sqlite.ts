import { mkdir } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { Analysis, Snapshot } from "../../index-model";
import { digest } from "../indexing/source";
import { memoryCache } from "./memory";
import type { AnalysisCache, OpenCache } from "./types";

function storage(
	db: DatabaseSync,
	key: string,
	memory: AnalysisCache,
): AnalysisCache {
	db.exec(`PRAGMA trusted_schema=OFF;
 CREATE TABLE IF NOT EXISTS files(
 path TEXT PRIMARY KEY, scope TEXT NOT NULL, hash TEXT NOT NULL,
 payload TEXT NOT NULL, checksum TEXT NOT NULL
 ) WITHOUT ROWID`);
	const read = db.prepare(
		"SELECT payload,checksum FROM files WHERE path=? AND scope=? AND hash=?",
	);
	const dbHash = db.prepare(
		"SELECT 1 FROM files WHERE path=? AND scope=? AND hash=?",
	);
	const hits = new Set<string>();
	// A hit can be reused on publish only if another writer hasn't replaced it.
	const revision = db.prepare("PRAGMA data_version");
	const initial = revision.get()?.data_version;
	const write = db.prepare("INSERT OR REPLACE INTO files VALUES (?,?,?,?,?)");
	const remove = db.prepare("DELETE FROM files WHERE path=?");
	function persist(snapshot: Snapshot) {
		db.exec("BEGIN IMMEDIATE");
		try {
			const unchanged = initial === revision.get()?.data_version;
			for (const row of db.prepare("SELECT path FROM files").all()) {
				const path = String(row.path);
				if (!Object.hasOwn(snapshot.analysis, path)) remove.run(path);
			}
			for (const [path, entry] of Object.entries(snapshot.analysis)) {
				if (unchanged && hits.has(path)) continue;
				const payload = JSON.stringify(entry);
				write.run(path, key, entry.sourceHash ?? "", payload, digest(payload));
			}
			db.exec("COMMIT");
		} catch (error) {
			db.exec("ROLLBACK");
			throw error;
		}
	}
	return {
		warm:
			memory.warm ||
			!!db.prepare("SELECT 1 FROM files WHERE scope=? LIMIT 1").get(key),
		async get(path, hash) {
			const cached = await memory.get(path, hash);
			if (cached) {
				if (dbHash.get(path, key, hash)) hits.add(path);
				return cached;
			}
			const row = read.get(path, key, hash);
			if (
				!row ||
				typeof row.payload !== "string" ||
				digest(row.payload) !== row.checksum
			)
				return;
			const entry: Analysis = JSON.parse(row.payload);
			if (
				entry.sourceHash !== hash ||
				!Array.isArray(entry.errors) ||
				!Array.isArray(entry.imports) ||
				!Array.isArray(entry.definitions)
			)
				return;
			hits.add(path);
			return entry;
		},
		async publish(snapshot) {
			await memory.publish(snapshot);
			try {
				persist(snapshot);
			} catch {
				console.warn("SQLite write failed. Keeping the index in memory.");
			}
		},
		close() {
			db.close();
		},
	};
}

export function sqliteCache(directory: string): OpenCache {
	return async (scope, previous) => {
		const memory = await memoryCache(scope, previous);
		const rel = relative(scope.root, directory);
		if (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`))
			return memory;
		let db: DatabaseSync | undefined;
		try {
			const { DatabaseSync } = await import("node:sqlite");
			await mkdir(directory, { recursive: true, mode: 0o700 });
			db = new DatabaseSync(join(directory, `${digest(scope.root)}.sqlite`));
			return storage(
				db,
				digest(
					JSON.stringify([
						scope.root,
						scope.analyzerVersion,
						scope.annotations,
					]),
				),
				memory,
			);
		} catch {
			db?.close();
			console.warn("SQLite unavailable. Using the in-memory index.");
			return memory;
		}
	};
}
