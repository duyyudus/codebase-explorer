import { fileURLToPath } from "node:url";
import { defineConfig, type PreviewServer, type ViteDevServer } from "vite";

const fixture = fileURLToPath(
	new URL("./tests/fixtures/storefront/", import.meta.url),
);

function storefront(server: ViteDevServer | PreviewServer) {
	let indexed: import("./src/index-model").Snapshot | undefined;
	server.middlewares.use("/api/source", async (req, res) => {
		if (req.method !== "GET" || req.headers["x-explorer"] !== "source") {
			res.writeHead(403).end();
			return;
		}
		const params = new URL(req.url ?? "/", "http://localhost").searchParams;
		const { sourceAt } = await import("./src/server/indexer");
		const result = await sourceAt(
			fixture,
			indexed,
			params.get("path"),
			params.get("hash"),
		);
		res
			.writeHead(result.status, {
				"Content-Type": "application/json",
				"Cache-Control": "no-store",
			})
			.end(JSON.stringify(result));
	});
	server.middlewares.use("/api/index", async (req, res, next) => {
		if (req.method !== "GET" || req.headers["x-explorer"] !== "index") {
			res.writeHead(403).end();
			return;
		}
		try {
			const { indexRepository } = await import("./src/server/indexer");
			const snapshot = await indexRepository(fixture);
			indexed = snapshot;
			res.writeHead(200, {
				"Content-Type": "application/json",
				"Cache-Control": "no-store",
			});
			res.end(JSON.stringify({ ...snapshot, demo: true }));
		} catch (error) {
			next(error);
		}
	});
}
export default defineConfig({
	plugins: [
		{
			name: "storefront-demo",
			configureServer: storefront,
			configurePreviewServer: storefront,
		},
	],
});
