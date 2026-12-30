import { PassThrough } from "node:stream";
import type { FastifyInstance } from "fastify";
import type { ScanProgress } from "../index-model";
import { indexRepository, sourceAt } from "./indexer";
import type { IndexOptions } from "./indexing/context";
export function registerRoutes(
	server: FastifyInstance,
	root: string,
	includeDirs: string[],
	options: IndexOptions,
) {
	let cached: Awaited<ReturnType<typeof indexRepository>> | undefined;
	let pending: ReturnType<typeof indexRepository> | undefined;
	const listeners = new Set<PassThrough>();
	let latest: ScanProgress | undefined;
	function progress(p: ScanProgress) {
		latest = p;
		for (const client of listeners)
			if (!client.destroyed && !client.writableNeedDrain)
				client.write(`${JSON.stringify(p)}\n`);
	}
	function start() {
		return indexRepository(root, includeDirs, {
			...options,
			previous: cached,
			onProgress: progress,
		})
			.then((snapshot) => {
				cached = snapshot;
				return snapshot;
			})
			.finally(() => {
				pending = undefined;
				latest = undefined;
			});
	}
	server.get("/api/source", async (req, res) => {
		if (req.headers["x-explorer"] !== "source") return res.code(403).send();
		const { path, hash } = req.query as Record<string, unknown>;
		const result = await sourceAt(root, cached, path, hash, options.maxMiB);
		return res
			.header("Cache-Control", "no-store")
			.code(result.status)
			.send(result);
	});
	server.get("/api/index", async (req, res) => {
		if (req.headers["x-explorer"] !== "index") return res.code(403).send();
		res.header("Cache-Control", "no-store");
		if (!pending && cached && req.headers["x-refresh"] !== "1") return cached;
		pending ??= start();
		const scan = pending;
		if (req.headers.accept !== "application/x-ndjson") return scan;
		const stream = new PassThrough();
		listeners.add(stream);
		stream.once("close", () => listeners.delete(stream));
		if (latest) stream.write(`${JSON.stringify(latest)}\n`);
		scan.then(
			(snapshot) => {
				if (!stream.destroyed) stream.end(`${JSON.stringify({ snapshot })}\n`);
			},
			() => stream.end('{"error":true}\n'),
		);
		return res.type("application/x-ndjson").send(stream);
	});
}
