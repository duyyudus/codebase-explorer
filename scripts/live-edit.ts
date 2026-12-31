import assert from "node:assert/strict";
import {
	mkdir,
	mkdtemp,
	readFile,
	realpath,
	rm,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import serveStatic from "@fastify/static";
import fastify from "fastify";
import { revisions } from "../src/api/revisions";
import { localCache, sqliteCache } from "../src/server/cache/sqlite";
import { indexRepository } from "../src/server/indexer";
import { digest, readText } from "../src/server/indexing/source";
import { registerRoutes } from "../src/server/routes";
import { browserLatency } from "./browser-latency";

const [, , input, target = "src/llama.cpp"] = process.argv;
if (!input) throw Error("Expected path to yllama.cpp");
const original = await realpath(input);
const baseline = await indexRepository(original, [], {
	openCache: localCache(),
});
assert(Object.hasOwn(baseline.analysis, target));
const temp = await mkdtemp(join(tmpdir(), "explorer-edit-"));
const root = join(temp, basename(original));
const server = fastify();
try {
	// Copy only indexed files. Never edit the checkout or follow links in the copy.
	for (const file of baseline.files) {
		const dest = resolve(root, file);
		assert(dest.startsWith(root + sep));
		await mkdir(dirname(dest), { recursive: true });
		await writeFile(dest, await readFile(join(original, file)));
	}
	if (baseline.buildEntries) {
		const db = "build/compile_commands.json";
		const text = await readText(original, db, 64);
		await mkdir(join(root, "build"), { recursive: true });
		await writeFile(
			join(root, db),
			text
				.replaceAll(original.split(sep).join("/"), root.split(sep).join("/"))
				.replaceAll(
					JSON.stringify(original).slice(1, -1),
					JSON.stringify(root).slice(1, -1),
				),
		);
	}
	let reads = 0,
		parsed = 0,
		started = 0,
		elapsed = 0;
	registerRoutes(
		server,
		root,
		[],
		{
			openCache: sqliteCache(join(temp, "db")),
			onTask({ reused }) {
				reads++;
				if (!reused) parsed++;
			},
			onProgress({ phase, path }) {
				if (phase === "discover" && !path) {
					started = performance.now();
					reads = parsed = 0;
				}
				if (phase === "prepare") elapsed = performance.now() - started;
			},
		},
		root,
	);
	const browser = process.argv.includes("--browser");
	if (browser) await server.register(serveStatic, { root: resolve("dist") });
	const url = await server.listen({ host: "127.0.0.1", port: 0 });
	const opened = await fetch(`${url}/api/open`, {
		method: "POST",
		headers: { "content-type": "application/json", "x-explorer": "open" },
		body: JSON.stringify({ path: root }),
	});
	const { id } = await opened.json();
	async function request(method: string, manual = false, signal?: AbortSignal) {
		const res = await fetch(`${url}/api/${method}`, {
			signal,
			headers: {
				"x-workspace": id,
				"x-explorer": method,
				"x-refresh": manual ? "1" : "0",
			},
		});
		assert(res.ok);
		return res;
	}
	let revision = "";
	async function scan(manual: boolean) {
		reads = parsed = elapsed = 0;
		const res = await request("index", manual);
		revision = res.headers.get("x-revision") ?? "";
		const body = await res.text();
		return { hash: digest(body), reads, parsed, ms: Math.round(elapsed) };
	}
	const initial = await scan(true);
	console.log("initial", initial);
	assert.equal(initial.hash, digest(JSON.stringify(baseline)));
	const file = join(root, target);
	const source = await readFile(file, "utf8");
	if (browser) {
		const extras = process.argv.includes("--bursts")
			? baseline.files
					.filter(
						(p) =>
							p !== target &&
							dirname(p) === dirname(target) &&
							p.endsWith(".cpp"),
					)
					.sort()
					.slice(0, 11)
					.map((p) => join(root, p))
			: [];
		if (process.argv.includes("--bursts")) assert.equal(extras.length, 11);
		await browserLatency(url, file, source, target, extras, () => ({
			reads,
			parsed,
			elapsed,
		}));
		// Compare the last pushed snapshot with a forced full validation.
		const live = await scan(false);
		const checked = await scan(true);
		assert.equal(live.hash, checked.hash);
		console.log("Verified final snapshot", checked.hash);
	} else {
		const ctrl = new AbortController();
		const stream = revisions(await request("changes", false, ctrl.signal));
		try {
			for (let i = 0; i < 6; i++) {
				const t = performance.now();
				await writeFile(file, `${source}\nvoid explorer_probe_${i}() {}\n`);
				const timeout = setTimeout(() => ctrl.abort(), 10000);
				try {
					while (true) {
						const item = await stream.next();
						assert(!item.done, "Change stream disconnected");
						if (item.value > Number(revision)) break;
					}
				} finally {
					clearTimeout(timeout);
				}
				const live = await scan(false);
				const total = Math.round(performance.now() - t);
				const full = await scan(true);
				assert.equal(live.hash, full.hash);
				assert.equal(live.parsed, 1);
				console.log(
					i ? "edit" : "warmup",
					live.ms,
					total,
					live.reads,
					live.parsed,
					full.ms,
					live.hash.slice(0, 12),
				);
			}
		} finally {
			ctrl.abort();
			await stream.return();
		}
	}
} finally {
	await server.close();
	await rm(temp, { recursive: true, force: true, maxRetries: 3 });
}
