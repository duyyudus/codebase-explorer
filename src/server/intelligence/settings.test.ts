import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import {
	activate,
	configured,
	makeDefault,
	remove,
	save,
	publicSettings as summary,
} from "./settings";

let directory: string;
let env: NodeJS.ProcessEnv;
beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), "explorer-settings-"));
	env = { EXPLORER_LLM_SETTINGS: join(directory, "nested", "model.json") };
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));
const remote = { url: "https://models.example/api/v1/", key: "secret-key" };

const raw = () => readFileSync(String(env.EXPLORER_LLM_SETTINGS), "utf8");
const store = (value: unknown) => {
	save(remote, env);
	writeFileSync(String(env.EXPLORER_LLM_SETTINGS), JSON.stringify(value));
};

test("falls back to the local default, then uses an added endpoint", () => {
	expect(configured(env).url).toBe("http://127.0.0.1:8001/v1");
	const shown = save({ ...remote, name: "Hosted", model: " a/b " }, env);
	expect(shown).toMatchObject({
		url: "https://models.example/api/v1",
		model: "a/b",
		hasKey: true,
		managed: false,
	});
	expect(shown.endpoints.map((e) => e.name)).toEqual(["Local", "Hosted"]);
	expect(JSON.stringify(summary(env))).not.toContain("secret-key");
	expect(configured(env).key).toBe("secret-key");
});
test("switches, edits and removes endpoints independently", () => {
	const id = save(remote, env).active;
	const second = save({ url: "https://second.example/v1" }, env).active;
	expect(configured(env).key).toBeUndefined();
	// Editing an endpoint that is not in use must not switch to it.
	save({ id, url: remote.url, model: "edited", keepKey: true }, env);
	expect(configured(env).url).toBe("https://second.example/v1");
	expect(() => remove(second, env)).toThrow("Choose another");
	activate(id, env);
	expect(configured(env)).toMatchObject({ key: "secret-key", model: "edited" });
	remove(second, env);
	makeDefault(id, env);
	remove("local", env);
	expect(summary(env).endpoints).toHaveLength(1);
	expect(() => remove(id, env)).toThrow("Add another");
	expect(() => activate(second, env)).toThrow("no longer exists");
	expect(() => save({ ...remote, id: second }, env)).toThrow("no longer");
	makeDefault(save({ url: "http://localhost:1/v1" }, env).active, env);
	remove(id, env);
	expect(raw()).not.toContain("secret-key");
});
test("keeps the default for benchmarks when another endpoint is selected", () => {
	const id = save(remote, env).active;
	// Adding or selecting an endpoint leaves the default alone.
	expect(configured(env, "default").url).toBe("http://127.0.0.1:8001/v1");
	makeDefault(id, env);
	activate("local", env);
	expect(configured(env).url).toBe("http://127.0.0.1:8001/v1");
	expect(configured(env, "default").key).toBe("secret-key");
	expect(summary(env).default).toBe(id);
	expect(() => remove(id, env)).toThrow("default first");
	store({ active: "a", endpoints: [{ id: "a", url: remote.url }] });
	expect(configured(env, "default").url).toBe("https://models.example/api/v1");
});
test("keeps a saved key only for the same endpoint and server", () => {
	const id = save(remote, env).active;
	const elsewhere = "https://elsewhere.example/v1";
	expect(() => save({ id, url: elsewhere, keepKey: true }, env)).toThrow(
		"new server",
	);
	expect(configured(env).url).toBe("https://models.example/api/v1");
	save({ url: remote.url, keepKey: true }, env);
	expect(configured(env).key).toBeUndefined();
	activate(id, env);
	save({ id, url: remote.url }, env);
	expect(configured(env).key).toBeUndefined();
});
test("carries over settings saved as a single endpoint", () => {
	store({ url: "https://models.example/api/v1", key: "secret-key" });
	expect(configured(env).key).toBe("secret-key");
	activate("local", env);
	expect(summary(env).endpoints).toHaveLength(2);
	expect(activate("saved", env).hasKey).toBe(true);
});
test("rejects unsafe or malformed settings without writing them", () => {
	for (const value of [
		undefined,
		{ url: "" },
		{ url: "file:///etc/passwd" },
		{ url: "https://user:pass@models.example/v1" },
		{ url: "http://models.example/v1", key: "secret-key" },
		{ url: remote.url, key: "two words" },
		{ url: remote.url, model: "x".repeat(257) },
		{ url: remote.url, model: 4 },
		{ url: remote.url, name: "x".repeat(61) },
	])
		expect(() => save(value, env)).toThrow();
	expect(configured(env).url).toBe("http://127.0.0.1:8001/v1");
	save({ url: "http://localhost:9000/v1", key: "local-key" }, env);
	expect(configured(env).key).toBe("local-key");
});
test("environment variables win and lock the form", () => {
	save(remote, env);
	const before = raw();
	const scripted = { ...env, EXPLORER_LLM_URL: "http://localhost:7000/v1" };
	// A saved key must not reach the endpoint chosen by the environment.
	expect(configured(scripted).key).toBeUndefined();
	expect(summary(scripted).managed).toBe(true);
	for (const change of [save, activate, makeDefault, remove])
		expect(() => change(remote, scripted)).toThrow("environment");
	expect(raw()).toBe(before);
});
test("reports damaged settings instead of using another endpoint", () => {
	const entry = { id: "a", url: remote.url };
	for (const value of [
		null,
		{},
		{ active: "a", endpoints: [] },
		{ active: "missing", endpoints: [entry] },
		{ active: "a", default: "missing", endpoints: [entry] },
		{ active: "a", endpoints: [{ url: remote.url }] },
	]) {
		rmSync(String(env.EXPLORER_LLM_SETTINGS), { force: true });
		store(value);
		expect(() => configured(env)).toThrow(/damaged|Invalid/);
		// A failed edit must not discard keys that may still be recoverable.
		expect(() => save(remote, env)).toThrow();
	}
});
