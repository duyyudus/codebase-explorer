import { fileURLToPath } from "node:url";
import fastify from "fastify";
import { defineConfig, type PreviewServer, type ViteDevServer } from "vite";
import { registerRoutes } from "./src/server/routes";

const fixture = fileURLToPath(
	new URL("./tests/fixtures/storefront/", import.meta.url),
);

async function explorer(server: ViteDevServer | PreviewServer) {
	const api = fastify();
	registerRoutes(api, undefined, [], {}, fixture);
	await api.ready();
	server.middlewares.use((req, res, next) => {
		if (!req.url?.startsWith("/api/")) return next();
		api.routing(req, res);
	});
	server.httpServer?.once("close", () => void api.close());
}
export default defineConfig({
	// Large benchmark checkouts contain unrelated HTML entry points.
	optimizeDeps: { entries: ["index.html"] },
	server: { watch: { ignored: ["**/.benchmarks/**"] } },
	plugins: [
		{
			name: "explorer-api",
			configureServer: explorer,
			configurePreviewServer: explorer,
		},
	],
});
