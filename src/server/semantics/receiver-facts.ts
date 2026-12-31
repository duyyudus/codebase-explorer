import type { SgNode } from "@ast-grep/napi";

// A nearer binding with an unknown type must mask outer declarations too.
export function receiverFacts() {
	const bindings = new Map<
		string,
		{ type: string | null; end: number; closure?: number }[]
	>();
	function bind(name: string, type: string | undefined, end: number) {
		if (!name) return;
		const list = bindings.get(name) ?? [];
		list.push({ type: type ?? null, end });
		bindings.set(name, list);
	}
	function current(name: string, start: number) {
		const list = bindings.get(name);
		while (list?.length && list[list.length - 1].end <= start) list.pop();
		return list?.at(-1);
	}
	function lookup(name: string, start: number) {
		return current(name, start)?.type;
	}
	function record(node: SgNode, kind: string, end: number, start: number) {
		const native = kind === "declaration" || kind === "parameter_declaration";
		let type = node
			.field("type")
			?.text()
			.replace(/^:\s*|^(?:struct|class)\s+/, "");
		if (native) {
			const typeId = node.field("type")?.id();
			for (const entry of node.children()) {
				if (!entry.isNamed() || entry.id() === typeId) continue;
				let d = entry;
				for (
					let next = d.field("declarator");
					next;
					next = d.field("declarator")
				)
					d = next;
				if (d.kind() === "reference_declarator") d = d.children().at(-1) ?? d;
				if (d.kind() !== "identifier") continue;
				const value = entry.field("value");
				let inferred = type;
				if (type === "auto") {
					const raw = value?.text() ?? "";
					inferred =
						raw.match(
							/^(?:static|dynamic)_cast<\s*(?:const\s+)?(\w+)\s*[*&]*\s*>/,
						)?.[1] ??
						raw.match(/^new\s+(\w+)/)?.[1] ??
						lookup(raw.replace(/^[*&]/, ""), start) ??
						undefined;
				}
				bind(d.text(), inferred, end);
			}
		} else {
			const name =
				node.field("name") ??
				node.field("pattern") ??
				node.field("left") ??
				node.children()[0];
			const value = node.field("value") ?? node.field("right");
			if (!type && value?.kind() === "new_expression")
				type = value.field("constructor")?.text();
			if (name?.kind() === "identifier") bind(name.text(), type, end);
		}
	}
	function closure(name: string, start: number, index?: number) {
		const binding = current(name, start);
		if (binding && index !== undefined) binding.closure = index;
		return binding?.closure;
	}
	return { record, lookup, closure };
}
