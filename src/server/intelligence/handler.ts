import { PassThrough } from "node:stream";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Guide } from "../../guide";
import type { Snapshot } from "../../index-model";
import type { Selection } from "../../intelligence";
import { workflowContext } from "../discovery/context";
import { curate } from "../discovery/curate";
import { stepContext } from "../flow/context";
import type { flows } from "../flow/service";
import { authorize, client, ModelError } from "./client";
import { generate } from "./generate";
import { type Schedule, schedule } from "./schedule";
import {
	activate,
	configured,
	makeDefault,
	publicSettings,
	remove,
	save,
} from "./settings";

function message(e: unknown) {
	return e instanceof ModelError
		? e.message
		: "Could not generate an explanation.";
}
export function intelligence(
	root: string,
	current: () => Snapshot | undefined,
	loadFlow: ReturnType<typeof flows>,
	loadGuide?: () => Promise<Guide>,
) {
	let active: AbortController | undefined;
	let job: { id: string; queue: Schedule } | undefined;
	return {
		busy: () => !!active,
		close: () => active?.abort(),
		async request(req: FastifyRequest, res: FastifyReply) {
			if (req.headers["x-explorer"] !== "explain") return res.code(403).send();
			const body = req.body as {
				action?: string;
				id?: string;
				path?: string;
				selection?: Selection;
				step?: number;
				workflow?: number;
				catalogKey?: string;
				votes?: number;
				hash?: string;
				refresh?: boolean;
				settings?: unknown;
			};
			const controller = new AbortController();
			const signal = controller.signal;
			res.raw.once("close", () => controller.abort());
			try {
				if (body?.action === "configure") return save(body.settings);
				if (body?.action === "activate") return activate(body.id);
				if (body?.action === "default") return makeDefault(body.id);
				if (body?.action === "remove") return remove(body.id);
				if (body?.action === "settings") return publicSettings();
				const config = configured();
				const api = client(config);
				if (body?.action === "models")
					return { models: await api.models(signal) };
				if (
					body?.action &&
					["pause", "resume", "focus"].includes(body.action)
				) {
					if (!job || body.id !== job.id)
						throw new ModelError("Analysis is no longer running.");
					job.queue.control(body.action, body.path);
					return { ok: true };
				}
				if (body?.action !== "generate" && body?.action !== "curate")
					throw new ModelError("Invalid generation action.");
				const model = authorize(config, body);
				if (active) throw new ModelError("An explanation is already running.");
				const repo = current(),
					selection = body.selection;
				if (body.action === "curate") {
					if (!repo || !loadGuide) throw new ModelError("No current guide.");
					active = controller;
					try {
						const guide = await loadGuide();
						if (!body.catalogKey || body.catalogKey !== guide.catalogKey)
							throw new ModelError("Refresh the catalog before sharing.");
						if (repo !== current()) throw new ModelError("Repository changed.");
						const result = await curate(
							root,
							guide,
							api,
							config.url,
							model,
							signal,
							{ votes: body.votes === 3 ? 3 : 1 },
						);
						if (repo !== current()) throw new ModelError("Repository changed.");
						return result;
					} finally {
						active = undefined;
					}
				}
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
				if (typeof body.id === "string" && body.id)
					job = { id: body.id, queue: schedule(signal) };
				emit({ progress: "Preparing source…" });
				void generate(root, repo, selection, {
					api,
					signal,
					model,
					url: config.url,
					queue: job?.queue,
					step:
						body.workflow !== undefined
							? async () => {
									if (!loadGuide || body.workflow === undefined)
										throw new ModelError("No current workflow.");
									return workflowContext(
										root,
										repo,
										await loadGuide(),
										selection,
										body.workflow,
									);
								}
							: body.step === undefined
								? undefined
								: async () => {
										if (
											selection.symbol === undefined ||
											!body.hash ||
											body.step === undefined
										)
											throw new ModelError("Invalid flow selection.");
										const data = await loadFlow(
											{ path: selection.path, symbol: selection.symbol },
											body.hash,
										);
										return stepContext(root, repo, data, body.step);
									},
					fresh: () => repo === current(),
					progress: (progress) => emit({ progress }),
					refresh: body.refresh === true,
				})
					.then(
						(result) => emit({ result }),
						(e) => emit({ message: message(e) }),
					)
					.finally(() => {
						job = undefined;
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
