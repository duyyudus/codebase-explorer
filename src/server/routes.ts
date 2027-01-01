import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { parse } from "node:path";
import { PassThrough } from "node:stream";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ScanProgress } from "../index-model";
import { syntax } from "./analyzers/syntax";
import { localCache } from "./cache/sqlite";
import { flows } from "./flow/service";
import { directory, folders } from "./folders";
import { guideLoader } from "./guide";
import { indexRepository, sourceAt } from "./indexer";
import type { IndexOptions } from "./indexing/context";
import { intelligence } from "./intelligence/handler";
import { savedOverview } from "./intelligence/saved";
import { navigationCache } from "./navigation/cache";
import { query, reader } from "./navigation/query";
import { references as findReferences } from "./references";
import { watchProject } from "./watch";

export function registerRoutes(
	server: FastifyInstance,
	suggested: string | undefined,
	includeDirs: string[],
	options: IndexOptions,
	fixture: string,
) {
	const sessions = new Map<
		string,
		{ root: string; demo: boolean; api: ReturnType<typeof workspace> }
	>();
	const home = homedir();
	server.addHook("preClose", async () => {
		for (const session of sessions.values()) session.api.close();
	});
	server.addHook("onRequest", async (req, res) => {
		if (!req.url.startsWith("/api/")) return;
		const { host, origin } = req.headers;
		const port = req.socket.localPort;
		const allowed = ["127.0.0.1", "localhost", "[::1]"].some(
			(h) => host === `${h}:${port}`,
		);
		if (
			!allowed ||
			!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
				req.socket.remoteAddress ?? "",
			) ||
			(origin && origin !== `http://${host}`) ||
			(req.headers["sec-fetch-site"] &&
				req.headers["sec-fetch-site"] !== "same-origin") ||
			!req.headers["x-explorer"]
		)
			return res.code(403).send();
		res
			.header("Cache-Control", "no-store")
			.header("Cross-Origin-Resource-Policy", "same-origin");
	});
	server.get("/api/welcome", async () => ({ home, suggested }));
	server.post<{ Body: { path?: string } }>("/api/folders", async (req, res) => {
		try {
			return await folders(req.body?.path);
		} catch {
			return res
				.code(400)
				.send({ message: "Enter an accessible absolute folder path." });
		}
	});
	server.post<{ Body: { path?: string; demo?: boolean } }>(
		"/api/open",
		async (req, res) => {
			const demo = req.body?.demo === true;
			let root: string;
			try {
				root = await directory(demo ? fixture : req.body?.path);
				if (root === parse(root).root) throw Error();
			} catch {
				return res.code(400).send({
					message: "Choose an accessible project folder below the drive root.",
				});
			}
			for (const [id, session] of sessions)
				if (session.root === root && session.demo === demo) {
					sessions.delete(id);
					sessions.set(id, session);
					return { id };
				}
			if (sessions.size >= 3) {
				const oldest = [...sessions].find(([, s]) => !s.api.busy());
				if (!oldest)
					return res
						.code(409)
						.send({ message: "Wait for an active scan to finish." });
				oldest[1].api.close();
				sessions.delete(oldest[0]);
			}
			const id = randomUUID();
			const configured = !demo && (!suggested || root === suggested);
			sessions.set(id, {
				root,
				demo,
				api: workspace(
					root,
					configured ? includeDirs : [],
					configured
						? options
						: { workers: options.workers, maxMiB: options.maxMiB },
					demo,
				),
			});
			return { id };
		},
	);
	server.post("/api/explain", async (req, res) => {
		const session = sessions.get(String(req.headers["x-workspace"]));
		if (!session) return res.code(410).send();
		return session.api.explain(req, res);
	});
	for (const method of [
		"index",
		"guide",
		"flow",
		"overview",
		"source",
		"syntax",
		"definition",
		"references",
		"changes",
	] as const) {
		server.get(`/api/${method}`, async (req, res) => {
			const session = sessions.get(String(req.headers["x-workspace"]));
			if (!session) return res.code(410).send();
			return session.api[method](req, res);
		});
	}
}
function workspace(
	root: string,
	includeDirs: string[],
	options: IndexOptions,
	demo: boolean,
) {
	const openCache = demo ? undefined : (options.openCache ?? localCache());
	const navigation = navigationCache(root, !demo && !options.openCache);
	const monitor = demo ? undefined : watchProject(root, options);
	let published: number | null = null;
	let scanning: number | null = null;
	let incremental = false;
	async function changes(req: FastifyRequest, res: FastifyReply) {
		if (req.headers["x-explorer"] !== "changes") return res.code(403).send();
		if (!monitor) return res.code(404).send();
		const stream = new PassThrough();
		const unsubscribe = monitor.subscribe((revision) => {
			if (stream.writableEnded || stream.destroyed) return;
			if (revision === null || stream.writableNeedDrain) {
				stream.end();
				return;
			}
			stream.write(`${JSON.stringify({ revision })}\n`);
		});
		stream.once("close", unsubscribe);
		res.raw.once("close", unsubscribe);
		return res.type("application/x-ndjson").send(stream);
	}
	let cached: Awaited<ReturnType<typeof indexRepository>> | undefined;
	let pending: ReturnType<typeof indexRepository> | undefined;
	const listeners = new Set<PassThrough>();
	let latest: ScanProgress | undefined;
	function progress(p: ScanProgress) {
		options.onProgress?.(p);
		latest = p;
		for (const client of listeners)
			if (!client.destroyed && !client.writableNeedDrain)
				client.write(`${JSON.stringify(p)}\n`);
	}
	function start(manual: boolean) {
		const paths = monitor?.take();
		return indexRepository(root, includeDirs, {
			...options,
			openCache,
			previous: cached,
			changedPaths: manual ? undefined : paths,
			onProgress: progress,
			onIgnoreRules: monitor?.onIgnoreRules,
		})
			.then((snapshot) => {
				if (demo) snapshot.demo = true;
				cached = snapshot;
				published = scanning;
				return snapshot;
			})
			.catch((error) => {
				monitor?.invalidate();
				throw error;
			})
			.finally(() => {
				pending = undefined;
				latest = undefined;
			});
	}
	async function references(
		req: FastifyRequest,
		res: FastifyReply,
		definition = false,
	) {
		if (
			req.headers["x-explorer"] !== (definition ? "definition" : "references")
		)
			return res.code(403).send();
		const { path, hash, name, line, column } = req.query as Record<
			string,
			unknown
		>;
		if (
			typeof name !== "string" ||
			name.length > 256 ||
			!/^[$_\p{ID_Start}][$\p{ID_Continue}]*$/u.test(name)
		)
			return res.code(400).send();
		const repo = cached;
		if (
			!repo ||
			typeof path !== "string" ||
			typeof hash !== "string" ||
			!Object.hasOwn(repo.analysis, path) ||
			repo.analysis[path].sourceHash !== hash
		)
			return res.code(409).send();
		const point = { line: Number(line), column: Number(column) };
		if (!Object.values(point).every((n) => Number.isSafeInteger(n) && n > 0))
			return res.code(400).send();
		const stop = () => res.raw.destroyed || repo !== cached;
		const fresh = () => !monitor || published === monitor.current();
		const raw = reader(root, repo, options.maxMiB);
		const read = fresh() ? navigation.wrap(repo, raw) : raw;
		if (definition) {
			const { resolution } = await query(repo, path, name, point, read, stop);
			if (stop()) return res.code(409).send();
			return resolution;
		}
		const run = () =>
			findReferences(root, repo, path, name, options.maxMiB, stop, point, read);

		const result = fresh()
			? await navigation.lookup(
					repo,
					[path, name, point],
					run,
					() => stop() || !fresh(),
				)
			: await run();
		if (repo !== cached) return res.code(409).send();
		return result;
	}
	async function source(
		req: FastifyRequest,
		res: FastifyReply,
		styled = false,
	) {
		if (req.headers["x-explorer"] !== (styled ? "syntax" : "source"))
			return res.code(403).send();
		const { path, hash } = req.query as Record<string, unknown>;
		const result = await sourceAt(root, cached, path, hash, options.maxMiB);
		if (styled && result.source !== undefined && typeof path === "string") {
			try {
				const tokens = await syntax(
					path,
					result.source,
					() => res.raw.destroyed,
				);
				if (tokens) return { tokens };
			} catch {
				/* Retain lexical highlighting if parsing fails. */
			}
			return res.code(204).send();
		}
		return res
			.header("Cache-Control", "no-store")
			.code(result.status)
			.send(result);
	}
	async function index(req: FastifyRequest, res: FastifyReply) {
		if (req.headers["x-explorer"] !== "index") return res.code(403).send();
		res.header("Cache-Control", "no-store");
		const manual = req.headers["x-refresh"] === "1";
		if (manual && pending && incremental) await pending.catch(() => undefined);
		const revision = monitor?.current() ?? null;
		if (!pending && cached && published === revision && !manual) {
			if (revision !== null) res.header("x-revision", String(revision));
			return cached;
		}
		if (!pending) {
			// Record the revision at start so edits during indexing trigger a follow-up.
			scanning = revision;
			incremental = !manual;
			pending = start(manual);
		}
		if (monitor)
			res.header(
				"x-revision",
				scanning === null ? "unavailable" : String(scanning),
			);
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
	}
	const currentSnapshot = () =>
		pending || (monitor && published !== monitor.current())
			? undefined
			: cached;
	const loadFlow = flows(root, currentSnapshot);
	const loadGuide = guideLoader(root, currentSnapshot);
	const ai = intelligence(root, currentSnapshot, loadFlow, loadGuide);
	return {
		flow: async (req: FastifyRequest, res: FastifyReply) => {
			const { path, symbol, hash } = req.query as Record<string, string>;
			try {
				return await loadFlow({ path, symbol: Number(symbol) }, hash);
			} catch {
				return res.code(409).send({
					message:
						"Unable to load this function. Refresh the project or choose another function.",
				});
			}
		},
		overview: async () => {
			const snapshot = currentSnapshot();
			const saved = snapshot ? await savedOverview(root, snapshot) : null;
			return { saved: currentSnapshot() === snapshot ? saved : null };
		},
		guide: async (_req: FastifyRequest, res: FastifyReply) => {
			try {
				return await loadGuide();
			} catch {
				return res.code(409).send();
			}
		},
		explain: ai.request,
		index,
		source,
		syntax: (req: FastifyRequest, res: FastifyReply) => source(req, res, true),
		definition: (req: FastifyRequest, res: FastifyReply) =>
			references(req, res, true),
		references,
		changes,
		close: () => {
			ai.close();
			navigation.close();
			monitor?.close();
		},
		busy: () => !!pending || ai.busy(),
	};
}
