import assert from "node:assert/strict";
import type { Guide } from "../src/guide";
export function checkDiscovery(guide: Guide, project: string) {
	const list = guide.workflows ?? [];
	const checks: [string, boolean][] = [];
	const check = (description: string, ok: unknown) =>
		checks.push([description, Boolean(ok)]);
	const at = (line: number) =>
		list.find(
			(w) => w.entry.path.endsWith("routes/chats.py") && w.entry.line === line,
		);
	if (project === "chat") {
		check(
			"declared cli",
			list[0]?.entry.path.endsWith("/main.py") && list[0].entry.line === 186,
		);
		check(
			"exclude Office helper",
			!list.some(
				(w) => w.entry.path.endsWith("documents.py") && w.entry.line === 197,
			),
		);
		for (const [line, client] of [
			[1023, 129],
			[1085, 145],
			[715, 804],
		]) {
			check(
				"client → handler " + line,
				at(line)?.steps[0]?.line === client &&
					at(line)?.steps[0]?.path.startsWith("frontend/"),
			);
		}
		check("SSE evidence", at(1023)?.steps[0].label.includes("SSE"));
		for (const name of ["_add_message", "run_reply", "run_loop", "stream_chat"])
			check(
				name,
				at(1023)?.steps.some((s) => s.label.endsWith(" · " + name)),
			);
		check(
			"document handling",
			at(715)?.steps.some((s) => s.label.endsWith("_document_text")),
		);
		for (const [file, role] of [
			["chat_store.py", "Chat storage"],
			["documents.py", "Document processing"],
			["llm/client.py", "Model client"],
		])
			check(role, guide.roles?.["backend/yudus_chat/" + file] === role);
	} else if (project === "native") {
		const main = list[0];
		check(
			"simple executable",
			main?.entry.path === "examples/simple/simple.cpp" &&
				main.entry.line === 25,
		);
		for (const [line, name] of [
			[98, "llama_model_load_from_file"],
			[164, "llama_process"],
			[186, "llama_process"],
			[195, "llama_sampler_sample"],
			[5304, "decode"],
		] as const)
			check(
				name + " at " + line,
				main?.steps.some(
					(s) => s.via?.line === line && s.label.endsWith(" · " + name),
				),
			);
		check("exclude tests", !list.some((w) => /^tests\//.test(w.entry.path)));
		check(
			"server executable",
			list.some((w) => w.entry.path.startsWith("tools/server/")),
		);
	} else throw Error("Choose --check=chat or --check=native");
	console.log(
		"Discovery checks",
		checks.filter(([, ok]) => ok).length,
		"/",
		checks.length,
	);
	assert.deepEqual(
		checks.filter(([, ok]) => !ok),
		[],
	);
}
