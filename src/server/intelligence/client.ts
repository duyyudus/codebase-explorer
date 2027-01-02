import { settingsName } from "../../intelligence";

export type Endpoint = {
	url: string;
	model?: string;
	key?: string;
	promptOnly?: boolean;
};
export class ModelError extends Error {}
export function endpoint(env = process.env): Endpoint {
	let url: URL;
	try {
		url = new URL(env.EXPLORER_LLM_URL || "http://127.0.0.1:8001/v1");
	} catch {
		throw new ModelError("Invalid EXPLORER_LLM_URL.");
	}
	if (
		!["http:", "https:"].includes(url.protocol) ||
		url.username ||
		url.password ||
		url.search ||
		url.hash
	)
		throw new ModelError(
			"Use an HTTP(S) base URL without credentials, query or fragment.",
		);
	return {
		url: url.href.replace(/\/+$/, ""),
		model: env.EXPLORER_LLM_MODEL?.trim() || undefined,
		key: env.EXPLORER_LLM_KEY,
		promptOnly: env.EXPLORER_LLM_FORMAT === "prompt",
	};
}
// Report the status only. Response bodies can contain private details.
function rejected(status: number) {
	const detail = `The model server returned HTTP ${status}.`;
	if (status === 401 || status === 403)
		return `${detail} Check the API key in ${settingsName}.`;
	if (status === 404)
		return `${detail} Check the endpoint URL and model ID in ${settingsName}.`;
	if (status === 402) return `${detail} Check your balance with the provider.`;
	if (status === 429) return `${detail} Wait a moment and try again.`;
	return detail;
}
export function client(config: Endpoint, send = fetch) {
	async function request(path: string, signal: AbortSignal, payload?: object) {
		try {
			const response = await send(`${config.url}/${path}`, {
				method: payload ? "POST" : "GET",
				redirect: "error",
				signal: AbortSignal.any([
					signal,
					AbortSignal.timeout(payload ? 180000 : 10000),
				]),
				headers: {
					"Content-Type": "application/json",
					...(config.key ? { Authorization: `Bearer ${config.key}` } : {}),
				},
				body: payload ? JSON.stringify(payload) : undefined,
			});
			if (!response.ok) throw new ModelError(rejected(response.status));
			return await response.json();
		} catch (e) {
			signal.throwIfAborted();
			if (e instanceof ModelError) throw e;
			if (e instanceof Error && e.name === "TimeoutError")
				throw new ModelError(
					`The AI model took too long to respond. Try again or choose a faster model in ${settingsName}.`,
				);
			throw new ModelError(
				`No AI model is reachable at ${new URL(config.url).host}. Start that server or choose another one in ${settingsName}.`,
			);
		}
	}
	return {
		async models(signal: AbortSignal) {
			if (config.model) return [config.model];
			const result = await request("models", signal);
			const ids: string[] = Array.isArray(result?.data)
				? result.data
						.map((m: { id?: string }) => m?.id)
						.filter(
							(id: unknown) =>
								typeof id === "string" && id.length > 0 && id.length <= 256,
						)
				: [];
			if (!ids.length)
				throw new ModelError(
					`The server did not list any models. Enter a model ID in ${settingsName}.`,
				);
			return ids;
		},
		async complete(
			model: string,
			system: string,
			prompt: string,
			signal: AbortSignal,
			format?: object,
			maxTokens = 2048,
		) {
			const data = await request("chat/completions", signal, {
				model,
				messages: [
					{ role: "system", content: system },
					{ role: "user", content: prompt },
				],
				response_format: config.promptOnly ? undefined : format,
				temperature: 0,
				max_tokens: maxTokens,
			});
			const choice = data?.choices?.[0];
			if (choice?.finish_reason === "length")
				throw new ModelError(
					"Model ran out of output tokens. Try a shorter selection or disable reasoning on the server.",
				);
			const text = choice?.message?.content;
			if (typeof text !== "string" || !text.trim())
				throw new ModelError("Model returned no text.");
			return text;
		},
	};
}
export type Client = ReturnType<typeof client>;
export function authorize(config: Endpoint, body: unknown) {
	const b = body as { consent?: boolean; endpoint?: string; model?: string };
	if (
		b?.consent !== true ||
		b.endpoint !== config.url ||
		typeof b.model !== "string" ||
		!b.model.trim() ||
		b.model.length > 256 ||
		(config.model && config.model !== b.model)
	)
		throw new ModelError(
			"Confirm the destination and model before sharing code.",
		);
	return b.model;
}
