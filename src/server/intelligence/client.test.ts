import { expect, test, vi } from "vitest";
import { authorize, client, endpoint } from "./client";

test("no implicit calls, browser cannot override endpoint or opt in silently", async () => {
	const config = endpoint({
		EXPLORER_LLM_URL: "http://localhost:8001/v1/",
		EXPLORER_LLM_KEY: "private",
	});
	const send = vi
		.fn<typeof fetch>()
		.mockResolvedValueOnce(Response.json({ data: [{ id: "local" }] }))
		.mockResolvedValueOnce(
			Response.json({ choices: [{ message: { content: "ok" } }] }),
		);
	const api = client(config, send),
		signal = new AbortController().signal;
	expect(send).not.toHaveBeenCalled();
	expect(() =>
		authorize(config, { model: "local", endpoint: config.url }),
	).toThrow();
	expect(() =>
		authorize(config, { model: "local", endpoint: "elsewhere", consent: true }),
	).toThrow();
	expect(await api.models(signal)).toEqual(["local"]);
	expect(await api.complete("local", "system", "source", signal)).toBe("ok");
	expect(send.mock.calls[1][0]).toBe(
		"http://localhost:8001/v1/chat/completions",
	);
	expect(send.mock.calls[1][1]?.redirect).toBe("error");
});
test("do not echo private endpoint errors", async () => {
	const api = client(
		endpoint({}),
		async () => new Response("private", { status: 401 }),
	);
	await expect(api.models(new AbortController().signal)).rejects.toThrow(
		"HTTP 401.",
	);
	expect(() =>
		endpoint({ EXPLORER_LLM_URL: "https://user:secret@example.com" }),
	).toThrow();
});
