import { mkdir, realpath } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { cacheDirectory } from "../cache/sqlite";
import { digest } from "../indexing/source";
import type { Unit } from "./extract";

export async function cache(root: string, directory = cacheDirectory()) {
	if (process.env.EXPLORER_CACHE === "off") return;
	let db: DatabaseSync | undefined;
	try {
		const outside = (path: string) => {
			const rel = relative(root, path);
			return isAbsolute(rel) || rel === ".." || rel.startsWith(`..${sep}`);
		};
		if (!outside(directory)) return;
		await mkdir(directory, { recursive: true, mode: 0o700 });
		if (!outside(await realpath(directory))) return;
		const { DatabaseSync } = await import("node:sqlite");
		const conn = new DatabaseSync(
			join(directory, `${digest(root)}.semantics.sqlite`),
		);
		db = conn;
		conn.exec(
			"PRAGMA trusted_schema=OFF; CREATE TABLE IF NOT EXISTS units(path TEXT PRIMARY KEY, version TEXT, payload TEXT, checksum TEXT) WITHOUT ROWID",
		);
		const get = conn.prepare(
			"SELECT payload,checksum FROM units WHERE path=? AND version=?",
		);
		const put = conn.prepare("INSERT OR REPLACE INTO units VALUES(?,?,?,?)");
		const remove = conn.prepare("DELETE FROM units WHERE path=?");
		return {
			get(path: string, version: string): Unit | undefined {
				try {
					const row = get.get(path, version);
					if (
						typeof row?.payload !== "string" ||
						digest(row.payload) !== row.checksum
					)
						return;
					const data = JSON.parse(row.payload);
					if (
						data.path === path &&
						Array.isArray(data.calls) &&
						Array.isArray(data.symbols)
					)
						return data;
				} catch {
					return;
				}
			},
			save(changed: Map<Unit, string>, paths: Set<string>) {
				try {
					conn.exec("BEGIN IMMEDIATE");
					for (const row of conn.prepare("SELECT path FROM units").all())
						if (typeof row.path === "string" && !paths.has(row.path))
							remove.run(row.path);
					for (const [unit, key] of changed) {
						const payload = JSON.stringify(unit);
						put.run(unit.path, key, payload, digest(payload));
					}
					conn.exec("COMMIT");
					return true;
				} catch {
					if (conn.isTransaction) conn.exec("ROLLBACK");
					return false;
				}
			},
			close: () => conn.close(),
		};
	} catch {
		db?.close();
		return;
	}
}
