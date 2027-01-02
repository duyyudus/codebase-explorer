import { randomUUID } from "node:crypto";
import {
	mkdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { type Endpoint, endpoint, ModelError } from "./client";

type Env = NodeJS.ProcessEnv;
type Entry = Endpoint & { id: string; name?: string };
// The app uses the active endpoint, benchmark scripts the default one.
type Store = { active: string; default: string; endpoints: Entry[] };
const names = [
	"EXPLORER_LLM_URL",
	"EXPLORER_LLM_MODEL",
	"EXPLORER_LLM_KEY",
	"EXPLORER_LLM_FORMAT",
] as const;

// Kept apart from the cache, which users may clear, and from any project.
export function settingsFile(env: Env = process.env) {
	return resolve(
		env.EXPLORER_LLM_SETTINGS ||
			join(homedir(), ".codebase-explorer", "model.json"),
	);
}
const managed = (env: Env) => names.some((name) => !!env[name]);

function parse(value: unknown): Endpoint {
	const v = (value ?? {}) as Record<string, unknown>;
	for (const name of ["url", "model", "key"])
		if (
			v[name] !== undefined &&
			(typeof v[name] !== "string" || (v[name] as string).length > 2048)
		)
			throw new ModelError("Invalid model settings.");
	const key = (v.key as string | undefined)?.trim();
	// Headers reject other characters with an error that could quote the key.
	if (key && !/^[\x21-\x7e]+$/.test(key))
		throw new ModelError("The API key contains unsupported characters.");
	const model = (v.model as string | undefined)?.trim();
	if (model && model.length > 256)
		throw new ModelError("The model name is too long.");
	if (typeof v.url !== "string" || !v.url.trim())
		throw new ModelError("Enter an endpoint URL.");
	const config = endpoint({
		EXPLORER_LLM_URL: v.url.trim(),
		EXPLORER_LLM_MODEL: model,
		EXPLORER_LLM_KEY: key || undefined,
		EXPLORER_LLM_FORMAT: v.promptOnly === true ? "prompt" : undefined,
	});
	const { protocol, hostname } = new URL(config.url);
	if (
		key &&
		protocol === "http:" &&
		!["localhost", "127.0.0.1", "[::1]"].includes(hostname)
	)
		throw new ModelError("Use HTTPS to send an API key to another computer.");
	return config;
}

const local = (): Entry => ({ ...endpoint({}), id: "local", name: "Local" });

function entry(value: unknown): Entry {
	const v = (value ?? {}) as Record<string, unknown>;
	const name = typeof v.name === "string" ? v.name.trim() : "";
	if (name.length > 60) throw new ModelError("The name is too long.");
	if (typeof v.id !== "string" || !v.id)
		throw new ModelError("Invalid model settings.");
	return { ...parse(v), id: v.id, name: name || undefined };
}

function read(env: Env): Store {
	let text: string;
	try {
		text = readFileSync(settingsFile(env), "utf8");
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code === "ENOENT")
			return { active: "local", default: "local", endpoints: [local()] };
		throw new ModelError("Could not read the saved model settings.");
	}
	let value: Partial<Store> & { url?: unknown };
	try {
		value = JSON.parse(text);
	} catch {
		throw new ModelError("The saved model settings are damaged.");
	}
	// The first version stored one endpoint without a list.
	if (value?.url !== undefined)
		return {
			active: "saved",
			default: "saved",
			endpoints: [local(), entry({ ...value, id: "saved" })],
		};
	if (!Array.isArray(value?.endpoints) || !value.endpoints.length)
		throw new ModelError("The saved model settings are damaged.");
	const endpoints = value.endpoints.map(entry);
	// Never fall back to another destination than the one chosen.
	const { active, default: preferred = active } = value;
	for (const id of [active, preferred])
		if (!endpoints.some((e) => e.id === id))
			throw new ModelError("The saved model settings are damaged.");
	return { active: String(active), default: String(preferred), endpoints };
}

function write(store: Store, env: Env) {
	const file = settingsFile(env);
	const temporary = `${file}.${process.pid}.tmp`;
	try {
		mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
		writeFileSync(temporary, JSON.stringify(store), { mode: 0o600 });
		renameSync(temporary, file);
	} catch {
		rmSync(temporary, { force: true });
		throw new ModelError("Could not save the model settings.");
	}
	return publicSettings(env);
}

// Environment variables take precedence so scripted setups stay predictable.
export function configured(
	env: Env = process.env,
	use: "active" | "default" = "active",
): Endpoint {
	if (managed(env)) return endpoint(env);
	const store = read(env);
	return find(store, store[use]);
}

// Keys never return to the browser.
const visible = ({ url, model, key, promptOnly }: Endpoint) => ({
	url,
	model,
	promptOnly: !!promptOnly,
	hasKey: !!key,
});
export function publicSettings(env: Env = process.env) {
	if (managed(env))
		return {
			...visible(endpoint(env)),
			managed: true,
			active: "",
			default: "",
			endpoints: [],
		};
	const { active, default: preferred, endpoints } = read(env);
	return {
		...visible(configured(env)),
		managed: false,
		active,
		default: preferred,
		endpoints: endpoints.map((e) => ({
			...visible(e),
			id: e.id,
			name: e.name,
		})),
	};
}

function editable(env: Env) {
	if (managed(env))
		throw new ModelError("The endpoint is set by environment variables.");
	return read(env);
}
function find(store: Store, id: unknown) {
	const found = store.endpoints.find((e) => e.id === id);
	if (!found) throw new ModelError("That endpoint no longer exists.");
	return found;
}

// Without an id this adds an endpoint and starts using it.
export function save(value: unknown, env: Env = process.env) {
	const store = editable(env);
	const input = (value ?? {}) as Record<string, unknown>;
	const previous = input.id === undefined ? undefined : find(store, input.id);
	if (!previous && store.endpoints.length >= 50)
		throw new ModelError("Remove an endpoint before adding another.");
	let next = entry({ ...input, id: previous?.id ?? randomUUID() });
	if (!next.key && input.keepKey === true && previous?.key) {
		// Never forward a stored key to a different server.
		if (new URL(previous.url).origin !== new URL(next.url).origin)
			throw new ModelError("Enter the API key for the new server.");
		next = entry({ ...next, key: previous.key });
	}
	return write(
		previous
			? {
					...store,
					endpoints: store.endpoints.map((e) => (e === previous ? next : e)),
				}
			: { ...store, active: next.id, endpoints: [...store.endpoints, next] },
		env,
	);
}

export function activate(id: unknown, env: Env = process.env) {
	const store = editable(env);
	return write({ ...store, active: find(store, id).id }, env);
}

export function makeDefault(id: unknown, env: Env = process.env) {
	const store = editable(env);
	return write({ ...store, default: find(store, id).id }, env);
}

export function remove(id: unknown, env: Env = process.env) {
	const store = editable(env);
	const gone = find(store, id);
	if (store.endpoints.length === 1)
		throw new ModelError("Add another endpoint before removing this one.");
	if (gone.id === store.active)
		throw new ModelError("Choose another endpoint before removing this one.");
	if (gone.id === store.default)
		throw new ModelError("Make another endpoint the default first.");
	return write(
		{ ...store, endpoints: store.endpoints.filter((e) => e !== gone) },
		env,
	);
}
