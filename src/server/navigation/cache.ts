import { createHash } from "node:crypto";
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

function fingerprint(repo: Snapshot) {
	// Stream the same JSON as the v3 cache fingerprint, without holding
	// every serialized definition and its UTF-8 encoding simultaneously.
	const hash = createHash("sha256").update("[3,[");
	let separator = "";
	for (const [file, a] of Object.entries(repo.analysis)) {
		hash.update(
			separator +
				JSON.stringify([file, a.sourceHash, a.recovery, a.definitions]),
		);
		separator = ",";
	}
	hash.update("],");
	hash.update(JSON.stringify(repo.sites));
	return hash.update("]").digest("hex");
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
			return async (path, text, focus) => {
				const hash = repo.analysis[path]?.sourceHash;
				if (!hash) return;
				const key = `facts/${path}`,
					version = `3/${hash}/${repo.analysis[path].recovery?.join()}`;
				const hit = get<Facts>(key, version);
				if (hit) return hit;
				if (focus) return read(path, text, focus);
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
				revision = fingerprint(repo);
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
