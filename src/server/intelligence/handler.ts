import { PassThrough } from "node:stream";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Snapshot } from "../../index-model";
import type { Selection } from "../../intelligence";
import { authorize, client, endpoint, ModelError } from "./client";
import { generate } from "./generate";

function message(e: unknown) {
	return e instanceof ModelError
		? e.message
		: "Could not generate an explanation.";
}
export function intelligence(
	root: string,
	current: () => Snapshot | undefined,
) {
	let active: AbortController | undefined;
	return {
		busy: () => !!active,
		close: () => active?.abort(),
		async request(req: FastifyRequest, res: FastifyReply) {
			if (req.headers["x-explorer"] !== "explain") return res.code(403).send();
			const body = req.body as {
				action?: string;
				selection?: Selection;
				hash?: string;
				refresh?: boolean;
			};
			const controller = new AbortController();
			const signal = controller.signal;
			res.raw.once("close", () => controller.abort());
			try {
				const config = endpoint();
				const api = client(config);
				if (body?.action === "settings")
					return { url: config.url, model: config.model };
				if (body?.action === "models")
					return { models: await api.models(signal) };
				if (body?.action !== "generate")
					throw new ModelError("Invalid generation action.");
				const model = authorize(config, body);
				if (active) throw new ModelError("An explanation is already running.");
				const repo = current(),
					selection = body.selection;
				if (
					!repo ||
					!selection ||
					typeof selection.path !== "string" ||
					repo.analysis[selection.path]?.sourceHash !== body.hash
				)
					throw new ModelError("Refresh the selection before generating.");
				const stream = new PassThrough();
				const emit = (data: object) => {
					if (!stream.destroyed) stream.write(`${JSON.stringify(data)}\n`);
				};
				active = controller;
				emit({ progress: "Preparing source…" });
				void generate(root, repo, selection, {
					api,
					signal,
					model,
					url: config.url,
					fresh: () => repo === current(),
					progress: (progress) => emit({ progress }),
					refresh: body.refresh === true,
				})
					.then(
						(result) => emit({ result }),
						(e) => emit({ message: message(e) }),
					)
					.finally(() => {
						active = undefined;
						stream.end();
					});
				return res.type("application/x-ndjson").send(stream);
			} catch (e) {
				return res.code(400).send({ message: message(e) });
			}
		},
	};
}
