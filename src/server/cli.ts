import { realpath, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import serveStatic from "@fastify/static";
import fastify from "fastify";
import { registerRoutes } from "./routes";

const args = process.argv.slice(2);
const input = args[0]?.startsWith("-") ? undefined : args.shift();
const root = input ? await realpath(input) : undefined;
if (root && !(await stat(root)).isDirectory())
	throw Error("Expected a directory");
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
for (const arg of args) {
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
registerRoutes(
	server,
	root,
	includeDirs,
	options,
	fileURLToPath(new URL("../../tests/fixtures/storefront/", import.meta.url)),
);
const url = await server.listen({
	host: "127.0.0.1",
	port: Number(process.env.EXPLORER_PORT ?? 0),
});
console.log(`Open ${url}/local`);
