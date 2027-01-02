import type { Workflow } from "../../guide";

type Shape = NonNullable<Workflow["resource"]>["shape"];
type Bucket = {
	name: string;
	ops: Map<number, Shape>;
	methods: Set<string>;
	members: Set<string>;
	operations: Set<string>;
	peers: Set<string>;
	clients: number;
	restricted: boolean;
};
const normalize = (name: string) =>
	name
		.toLowerCase()
		.replace(/[-_]/g, " ")
		.replace(/(ch|sh|x|z|ss)es$/, "$1")
		.replace(/([^s])s$/, "$1");

// An inline endpoint or a complete HTTP example is stronger evidence than
// a substring in prose, a source path or a link to another project.
function examples(readme: string) {
	const paths = new Set<string>();
	for (const m of readme.matchAll(
		/(?:`|\b(GET|POST|PUT|PATCH|DELETE)\s+|https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?)(\/[\w./{}~-]+)(?=[\s`"'?#)]|$)/g,
	)) {
		paths.add((m[1] ? m[1] + " " : "") + m[2].replace(/\/$/, ""));
	}
	return paths;
}

function segments(url: string) {
	const parts = url.split("/").filter(Boolean);
	while (
		parts.length &&
		(/^(?:api|v\d+(?:\.\d+)?)$/i.test(parts[0]) || parts[0].startsWith("{"))
	)
		parts.shift();
	return parts;
}

function endpoint(w: Workflow, namespaces: Set<string>) {
	const { entry } = w;
	if (!entry.router || (entry.routePaths?.length ?? 0) > 1) return;
	const [method, local] = entry.label.split(" ");
	const url = entry.routePaths?.[0] ?? entry.routeSuffix ?? local;
	const parts = segments(url);
	if (!parts.length) return;
	const restricted =
		/^(?:admin|internal|management|manage|monitor(?:ing)?|metrics)$/i.test(
			parts[0],
		);

	const nested = namespaces.has(entry.routeScope + "#" + parts[0]);
	const name = parts[(restricted || nested) && parts.length > 1 ? 1 : 0];
	if (name.startsWith("{")) return;
	const prefix = url.split("/").filter(Boolean);
	const base = prefix.slice(0, prefix.indexOf(name) + 1).join("/");
	const identity =
		(entry.routeScope ?? entry.path + "#" + entry.router) + "#" + base;
	const tail = parts.slice(parts.indexOf(name) + 1);
	const shape: Shape = !tail.length
		? "collection"
		: tail.length === 1 && tail[0].startsWith("{")
			? "member"
			: tail.length === 2 && tail[0].startsWith("{")
				? "child"
				: "action";
	return { method, identity, name, shape, restricted, tail };
}

// Use the mounted API surface, never the display capability classifier.
// References count distinct peer resources once, regardless of call frequency.
export function describeResources(list: Workflow[], readme: string) {
	const paths = examples(readme);
	const roots = new Map<string, Set<string>>();
	for (const { entry: e } of list) {
		if (
			!e.routeScope ||
			!/^(GET|POST) \/$/.test(e.label) ||
			(e.routePaths?.length ?? 0) > 1
		)
			continue;
		const parts = segments(e.routePaths?.[0] ?? e.routeSuffix ?? "");
		if (parts.length !== 2 || parts.some((p) => p.startsWith("{"))) continue;
		const key = e.routeScope + "#" + parts[0];
		const children = roots.get(key) ?? new Set<string>();
		children.add(parts[1]);
		roots.set(key, children);
	}
	const namespaces = new Set(
		[...roots].filter(([, children]) => children.size >= 2).map(([key]) => key),
	);
	const buckets = new Map<string, Bucket>();
	const owners = new Map<string, Set<string>>();
	const refs = new Map<string, Set<string>>();
	const index = (map: Map<string, Set<string>>, key: string, value: string) => {
		const values = map.get(key) ?? new Set<string>();
		values.add(value);
		map.set(key, values);
	};
	list.forEach((w, i) => {
		if (w.resource) delete w.resource;
		delete w.readmeRoute;
		const e = w.entry;
		const path =
			e.routePaths?.[0] ?? (!e.routeScope ? e.label.split(" ")[1] : undefined);
		if (
			e.router &&
			(e.routePaths?.length ?? 0) <= 1 &&
			path &&
			(paths.has(path.replace(/\/$/, "")) ||
				paths.has(e.label.split(" ")[0] + " " + path.replace(/\/$/, ""))) &&
			path !== "/"
		)
			w.readmeRoute = true;
		const r = endpoint(w, namespaces);
		if (!r) return;
		const { name, identity, shape, method, tail, restricted } = r;
		const b = buckets.get(identity) ?? {
			name,
			ops: new Map<number, Shape>(),
			methods: new Set<string>(),
			members: new Set<string>(),
			operations: new Set<string>(),
			peers: new Set<string>(),
			clients: 0,
			restricted,
		};
		b.ops.set(i, shape);
		if (shape === "action" || shape === "collection")
			b.operations.add(
				tail.map((part) => (part.startsWith("{") ? "{}" : part)).join("/"),
			);
		if (shape === "member" || shape === "collection") b.methods.add(method);
		if (tail[0]?.startsWith("{"))
			b.members.add(
				method +
					" " +
					tail.map((p) => (p.startsWith("{") ? "{}" : p)).join("/"),
			);
		if (w.reason.startsWith("Matched")) b.clients++;
		buckets.set(identity, b);
		index(owners, normalize(name), identity);
		for (const part of tail) {
			const subject =
				part.match(/^\{(.+?)_(?:id|key|uuid)(?::\w+)?\}$/)?.[1] ?? part;
			if (!subject.startsWith("{")) index(refs, normalize(subject), identity);
		}
		for (const step of w.steps) {
			if (!step.via || step.path === w.entry.path) continue;
			for (const segment of step.path
				.replace(/\.\w+$/, "")
				.split("/")
				.slice(-2))
				index(refs, normalize(segment), identity);
		}
	});
	if (!buckets.size) return;
	const overview = new Set(
		readme
			.slice(0, 6000)
			.replace(/https?:\/\/\S+|`[^`]*`/g, " ")
			.toLowerCase()
			.match(/[\p{L}\p{N}]+/gu)
			?.map(normalize),
	);
	for (const [key, b] of buckets) {
		const subject = normalize(b.name);
		if (owners.get(subject)?.size === 1) {
			for (const peer of refs.get(subject) ?? [])
				if (peer !== key) b.peers.add(peer);
		}
		// One-off endpoints without lifecycle or relationship evidence retain the
		// ordinary workflow score, including non-HTTP launchers and library entries.
		if (b.methods.size < 2 && b.members.size < 2 && b.operations.size < 3)
			continue;
		const mentioned =
			subject.length >= 4 &&
			subject.split(" ").every((word) => overview.has(word));
		for (const [i, shape] of b.ops) {
			list[i].resource = {
				key,
				name: b.name,
				shape,
				mentioned,
				methods: b.methods.size,
				members: b.members.size,
				operations: b.operations.size,
				clients: b.clients,
				related: b.peers.size,
				restricted: b.restricted,
			};
		}
	}
}

export function resourceScore(r: NonNullable<Workflow["resource"]>) {
	return (
		Math.min(1, r.methods / 4) +
		Math.min(0.5, Math.log2(1 + r.related) / 4) +
		Number(r.mentioned) * 0.75 +
		Math.log2(1 + r.members + Math.max(0, r.operations - 1) / 2) / 2 -
		Number(r.restricted)
	);
}
