import { mkdir, realpath } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { cacheDirectory } from "../cache/sqlite";
import { digest } from "../indexing/source";

export async function summaryCache(
	root: string,
	directory = cacheDirectory(),
	readOnly = false,
) {
	if (process.env.EXPLORER_CACHE === "off") return;
	let db: DatabaseSync | undefined;
	try {
		const workspace = await realpath(root);
		function outside(dir: string) {
			const rel = relative(workspace, dir);
			return isAbsolute(rel) || rel === ".." || rel.startsWith(`..${sep}`);
		}
		if (!outside(directory)) return;
		if (!readOnly) await mkdir(directory, { recursive: true, mode: 0o700 });
		if (!outside(await realpath(directory))) return;
		const { DatabaseSync } = await import("node:sqlite");
		const conn = new DatabaseSync(
			join(directory, `${digest(workspace)}.summaries.sqlite`),
			{ readOnly },
		);
		db = conn;
		conn.exec("PRAGMA trusted_schema=OFF");
		if (!readOnly)
			conn.exec(
				"CREATE TABLE IF NOT EXISTS summaries(id TEXT PRIMARY KEY, payload TEXT, checksum TEXT)",
			);
		const read = conn.prepare(
			"SELECT payload,checksum FROM summaries WHERE id=?",
		);
		const write = readOnly
			? undefined
			: conn.prepare("INSERT OR REPLACE INTO summaries VALUES(?,?,?)");
		return {
			get(id: string) {
				try {
					const row = read.get(id);
					if (
						typeof row?.payload === "string" &&
						digest(row.payload) === row.checksum
					)
						return row.payload;
				} catch {
					return;
				}
			},
			put(id: string, text: string) {
				try {
					if (!write) return;
					write.run(id, text, digest(text));
					conn.exec(
						"DELETE FROM summaries WHERE rowid IN (SELECT rowid FROM summaries ORDER BY rowid DESC LIMIT -1 OFFSET 512)",
					);
				} catch {
					/* A busy cache must not discard a valid answer. */
				}
			},
			close: () => conn.close(),
		};
	} catch {
		db?.close();
		return;
	}
}
