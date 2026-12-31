import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { Analysis, Snapshot } from "../../index-model";
import { digest } from "../indexing/source";
import { memoryCache } from "./memory";
import type { AnalysisCache, OpenCache } from "./types";

function storage(
	db: DatabaseSync,
	key: string,
	memory: AnalysisCache,
	previous?: Snapshot,
): AnalysisCache {
	db.exec(`PRAGMA trusted_schema=OFF;
 CREATE TABLE IF NOT EXISTS files(
 path TEXT PRIMARY KEY, scope TEXT NOT NULL, hash TEXT NOT NULL,
 payload TEXT NOT NULL, checksum TEXT NOT NULL
 ) WITHOUT ROWID;
 CREATE INDEX IF NOT EXISTS metadata ON files(scope,path,hash)`);
	const read = db.prepare(
		"SELECT payload,checksum FROM files WHERE path=? AND scope=? AND hash=?",
	);

	// A hit can be reused on publish only if another writer hasn't replaced it.
	const revision = db.prepare("PRAGMA data_version");
	const initial = revision.get()?.data_version;
	// Read only the covering index for memory hits and deletion detection.
	const metadata = new Map(
		db
			.prepare("SELECT path,hash,scope FROM files")
			.all()
			.map((row) => [String(row.path), row.scope === key ? row.hash : null]),
	);
	const hits = new Set<string>();
	const write = db.prepare("INSERT OR REPLACE INTO files VALUES (?,?,?,?,?)");
	const remove = db.prepare("DELETE FROM files WHERE path=?");
	function persist(snapshot: Snapshot) {
		db.exec("BEGIN IMMEDIATE");
		try {
			const unchanged = initial === revision.get()?.data_version;
			const paths = unchanged
				? metadata.keys()
				: db
						.prepare("SELECT path FROM files")
						.all()
						.map((row) => String(row.path));
			for (const path of paths) {
				if (!Object.hasOwn(snapshot.analysis, path)) remove.run(path);
			}
			for (const [path, entry] of Object.entries(snapshot.analysis)) {
				if (
					unchanged &&
					(hits.has(path) ||
						(previous?.analysis[path] === entry &&
							metadata.get(path) === entry.sourceHash))
				)
					continue;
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
				if (metadata.get(path) === hash) hits.add(path);
				return cached;
			}
			if (metadata.get(path) !== hash) return;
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
				previous,
			);
		} catch {
			db?.close();
			console.warn("SQLite unavailable. Using the in-memory index.");
			return memory;
		}
	};
}

export function cacheDirectory() {
	const base =
		process.platform === "win32"
			? process.env.LOCALAPPDATA
			: process.env.XDG_CACHE_HOME;
	const directory =
		process.env.EXPLORER_CACHE_DIR ||
		join(base || join(homedir(), ".cache"), "codebase-explorer");
	return resolve(directory);
}
export function localCache() {
	return process.env.EXPLORER_CACHE === "off"
		? memoryCache
		: sqliteCache(cacheDirectory());
}
