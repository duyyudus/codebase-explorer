import { realpath, stat } from "node:fs/promises";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";
import serveStatic from "@fastify/static";
import fastify from "fastify";
import type { ScanProgress } from "../index-model";
import { indexRepository, sourceAt } from "./indexer";

const input = process.argv[2];
if (!input) throw Error('Usage: pnpm explore "path/to/repository"');
const root = await realpath(input);
if (!(await stat(root)).isDirectory()) throw Error("Expected a directory");
const includeDirs: string[] = [];
const options: {
	maxMiB?: number;
	workers?: number;
	annotations: string[];
	database?: string;
	clangAst?: string;
} = {
	annotations: [],
};
for (const arg of process.argv.slice(3)) {
	if (arg.startsWith("-I") && arg.length > 2)
		includeDirs.push(arg.slice(2).replaceAll("\\", "/"));
	else if (/^--annotation=[A-Za-z_]\w*$/.test(arg))
		options.annotations.push(arg.slice(13));
	else if (/^--workers=([1-9]|1[0-6])$/.test(arg))
		options.workers = Number(arg.slice(10));
	else if (/^--max-mib=\d+$/.test(arg) && Number(arg.slice(10)) > 0)
		options.maxMiB = Number(arg.slice(10));
	else if (arg.startsWith("--clang-ast=") && arg.length > 12)
		options.clangAst = arg.slice(12);
	else if (arg.startsWith("--compile-db=") && arg.length > 13)
		options.database = arg.slice(13);
	else
		throw Error(
			"Expected --workers=1..16, -Ipath, --max-mib=N, --annotation=NAME --clang-ast=relative/path or --compile-db=relative/path",
		);
}
const server = fastify();
server.addHook("onRequest", async (req, res) => {
	if (req.headers.host !== `127.0.0.1:${req.socket.localPort}`)
		return res.code(403).send();
	res.header("Cross-Origin-Resource-Policy", "same-origin");
	res.header("X-Frame-Options", "DENY");
});
await server.register(serveStatic, {
	root: fileURLToPath(new URL("../../dist/", import.meta.url)),
});
server.get("/local", async (_req, res) => res.sendFile("index.html"));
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
const url = await server.listen({
	host: "127.0.0.1",
	port: Number(process.env.EXPLORER_PORT ?? 0),
});
console.log(`Exploring ${root}\nOpen ${url}/local`);
