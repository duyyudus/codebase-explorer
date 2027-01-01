import type { Location } from "../../guide";
import type { Sources } from "./roots";

const signals: [string, RegExp][] = [
	["Application startup", /\b(?:FastAPI|uvicorn\.run|create_app)\(/],
	["HTTP handlers", /^\s*@\w+\.(get|post|put|patch|delete)\(/m],
	["Chat storage", /INSERT INTO messages\b/i],
	["Database", /\b(?:sqlite3|aiosqlite)\.connect\(|CREATE TABLE /],
	["Model client", /\/chat\/completions/],
	["Reply generation", /\b(?:run_loop|stream_chat|run_reply)\(/],
	["Document processing", /\b(?:extract_pdf|DocumentError)\(/],
	["Streaming client", /\bparseSse\(/],
	["HTTP client", /\bfetch\(/],
];
export function responsibilities(texts: Sources, roots: Location[]) {
	const roles: Record<string, string> = Object.create(null);
	for (const [path, text] of texts) {
		if (path.endsWith(".toml")) continue;
		const match = signals.find(([, pattern]) => pattern.test(text));
		if (match) roles[path] = match[0];
	}
	for (const e of roots)
		if (e.label.startsWith("CLI")) roles[e.path] = "Application startup";
	return roles;
}
