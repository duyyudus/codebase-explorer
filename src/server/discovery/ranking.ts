import type { Guide } from "../../guide";
import { actionGroups } from "./action-groups";
import { hasApplicationEntry, purposeEvidence } from "./purpose";
import { resourceScore } from "./resources";
import { isDeclared, signals } from "./signals";

const tokens = (s: string) =>
	new Set(
		s
			.replace(/([a-z])([A-Z])/g, "$1 $2")
			.toLowerCase()
			.match(/[\p{L}\p{N}]+/gu) ?? [],
	);
// Compare catalog structure with evidence from the project overview and usage examples.
export function rank(guide: Guide) {
	const list = guide.workflows ?? [],
		facts = signals(guide);

	const goal = tokens(guide.purpose?.text ?? "");
	const hasLibrary = list.some((w) =>
		w.entry.label.startsWith("Public API · "),
	);
	const libraryOnly = hasLibrary && !hasApplicationEntry(list);
	const counts = new Map<string, number>();
	const titles = list.map((w) =>
		tokens(
			w.entry.label.startsWith("Public API · ") && libraryOnly
				? (w.title.split(" · ").at(-1) ?? w.title)
				: w.title.split(" · ")[0],
		),
	);
	for (const title of titles)
		for (const word of title) counts.set(word, (counts.get(word) ?? 0) + 1);

	const maxFiles = Math.max(1, ...facts.map((f) => f.files - 1));
	const maxShared = Math.max(1, ...facts.map((f) => f.shared));
	const maxReach = Math.max(1, ...facts.map((f) => f.reach));
	const pool = list.map((w, index) => {
		const { kind, files, reach, sites, shared } = facts[index];
		const matches = [...titles[index]].filter((word) => goal.has(word));
		const relevance = Math.max(
			0,
			...matches.map((word) => 1 - (counts.get(word) ?? 0) / list.length),
		);
		const declared = isDeclared(kind);
		// A decorated subcommand may only be reachable through a launcher.
		// An isolated verb in prose does not document an invocation.
		const subcommand = kind === "command" && !w.entry.label.includes(" → ");
		const launcher =
			(kind === "command" && !subcommand) ||
			kind === "package launch" ||
			w.packageTarget ||
			w.entry.label.endsWith("· library");
		const route = w.entry.label.match(/^([A-Z]+) (\/\S*)$/);
		const segments = route?.[2].split("/").filter(Boolean) ?? [];
		const resource = segments.filter((x) => !x.startsWith("{")).join("/");
		const client = kind === "streaming client" || kind === "matched request";
		const surface = launcher ? 2.5 : client ? 1 : declared ? 0.75 : 0.5;
		// Prefer direct API usage and commonly invoked public operations to long
		// samples dominated by implementation details.
		const direct = (w.publicCalls ?? 0) / Math.max(1, sites.size);
		const publicEvidence = w.publicApi
			? 1 + Math.sqrt(reach / maxReach)
			: direct;
		const docs =
			w.documented && !subcommand ? 2 : w.documentationLink ? 1 : relevance / 4;
		// A single linked helper should not erase all local handler evidence.
		const sparse = Boolean(route && !client && !sites.size);
		const localActivity =
			sparse || (kind === "route" && w.resource && w.resource.clients <= 1);
		const protocol =
			localActivity && route
				? (["GET", "POST"].includes(route[1]) ? 0.25 : 0) +
					(w.handlerCalls ?? 0) / ((w.handlerCalls ?? 0) + 3)
				: resource && !resource.includes("/")
					? 0.5
					: 0;
		// Client matches already supply evidence of a user action. Use overview
		// evidence to distinguish otherwise unpaired GET and POST handlers.
		const evidence = kind === "route" ? w.overviewResource : undefined;
		const topic = evidence ? Math.min(2, evidence.mentions) * 0.75 : 0;
		const collection = evidence?.paired ? 0.5 : 0;
		const external = kind === "streaming client" ? 1 : 0;
		const parent = w.entry.path.split("/").slice(0, -1).join("/");
		const family = route
			? w.entry.path + ":" + resource
			: w.entry.label.startsWith("Public API · ")
				? w.entry.path + ":" + w.entry.label.split(".")[0]
				: parent || w.entry.path;
		const supporting =
			/(^|\/)(?:benchmarks?|contrib|fixtures?|third_party|vendor|deps|dependencies|tests?|testing|testdata|generated|build)(?:\/|$)/i.test(
				w.entry.path,
			);

		const breadth = (files - 1) / maxFiles;
		const reuse = w.internal ? reach / maxReach : shared / maxShared;
		const why = [
			kind,
			files + (files === 1 ? " file" : " files"),
			sites.size + (sites.size === 1 ? " linked call" : " linked calls"),
		];
		const purpose = w.purposeSignal
			? purposeEvidence[w.purposeSignal]
			: undefined;
		if (purpose) why.push(purpose[1]);
		if (w.readmeRoute) why.push("Endpoint in README");
		if (w.resource) {
			const r = w.resource;
			why.push(r.name + " · " + r.shape);
			if (r.related) why.push(r.related + " referring resources");
			if (r.mentioned) why.push("Resource in README");
			if (r.restricted) why.push("Administrative namespace");
		}
		if (localActivity && w.handlerCalls)
			why.push(w.handlerCalls + " distinct handler calls");
		if (topic) why.push("Resource in README overview");
		if (collection) why.push("Collection GET and POST");
		if (w.documented) why.push("Named in README");
		else if (w.documentationLink) why.push("Linked from README");
		if (w.publicApi) why.push("Public API candidate");
		if (w.publicCalls) why.push(w.publicCalls + " direct API targets");
		if (w.packageTarget) why.push("Package target");
		if (reach) why.push(reach + " entry paths");
		if (shared) why.push(shared + " shared calls");
		if (relevance && !w.documented && !w.documentationLink)
			why.push("README match");
		return {
			index,
			api: w.entry.label.startsWith("Public API · "),
			profile: w.resource,
			kind,
			route: route?.[1],
			sparse,
			topic,
			title: w.title.toLowerCase(),
			path: w.entry.path,
			base:
				(purpose?.[0] ?? 0) +
				(purpose && w.entry.label.endsWith(".__call__") ? 2 : 0) +
				(subcommand ? -1.5 : 0) +
				(w.readmeRoute && (!w.resource || w.resource.clients > 1) ? 4 : 0) -
				(route &&
				/^\/(?:docs|redoc|healthz?|readyz?|livez?|metrics)\/?$/.test(route[2])
					? 2
					: 0) +
				surface +
				(breadth + reuse) / 2 +
				docs +
				publicEvidence +
				protocol +
				topic +
				collection +
				external -
				(supporting ||
				((w.resource || hasLibrary) &&
					/(^|\/)(docs?(?:_src)?|examples?|tutorials?)\//i.test(w.entry.path))
					? libraryOnly
						? 5
						: 2
					: 0),
			why: why.join(" · "),
			sites,
			group: w.capability ?? "Other",
			family,
		};
	});
	const order = (a: number, b: number) => {
		const x = list[a].entry,
			y = list[b].entry;
		return (
			x.path.localeCompare(y.path) ||
			x.line - y.line ||
			x.label.localeCompare(y.label)
		);
	};
	const groups = actionGroups(list);
	const chosen: typeof pool = [];
	const output = [];
	while (pool.length && chosen.length < 8) {
		const candidates = pool.map((item) => {
			let overlap = 0,
				repeats = 0,
				sameFile = 0,
				sameMethod = 0,
				internals = 0,
				duplicate = false;
			for (const prev of chosen) {
				if (
					prev.title === item.title &&
					(!prev.profile ||
						!item.profile ||
						prev.profile.name === item.profile.name)
				)
					duplicate = true;
				if (
					prev.family === item.family &&
					(item.sparse || prev.route === item.route)
				)
					repeats++;
				if (prev.path === item.path) sameFile++;
				if (item.route && prev.route === item.route && prev.path === item.path)
					sameMethod++;
				if (item.kind === "internal" && prev.kind === "internal") internals++;
				if (
					Boolean(list[prev.index].internal) !==
					Boolean(list[item.index].internal)
				)
					continue;
				let shared = 0;
				for (const site of item.sites) if (prev.sites.has(site)) shared++;
				overlap = Math.max(
					overlap,
					shared / Math.max(1, Math.min(prev.sites.size, item.sites.size)),
				);
			}
			const score =
				item.base -
				overlap / 2 -
				(item.api
					? repeats * (libraryOnly ? 0.4 : 1)
					: repeats / (1 + repeats) / 2) -
				(item.sparse || item.topic
					? sameFile * 0.35 + sameMethod * 0.25
					: !item.route
						? sameFile * 0.35
						: 0) -
				(duplicate ? 2 : 0) -
				internals * 0.4 +
				Number(
					!chosen.some((c) => c.kind === item.kind) && item.kind !== "entry",
				);
			const r = item.profile;
			if (!r) return { item, score, priority: score };
			const repeatsOfResource = chosen.filter(
				(c) => c.profile?.key === r.key,
			).length;
			// When independent client matches establish several real actions, keep
			// their direct evidence ahead of HTTP shape heuristics.
			if (r.clients > 1) {
				const weight =
					r.mentioned &&
					r.operations >= 3 &&
					!repeatsOfResource &&
					(item.route === "POST" || item.route === "GET")
						? Number(r.shape === "collection") +
							Math.log2(1 + r.operations) / 3 +
							Number(item.route === "POST") / 2
						: 0;
				return { item, score: score + weight, priority: score + weight };
			}
			const primary =
				r.shape === "collection"
					? 1.5
					: r.shape === "member"
						? 0.75
						: r.shape === "child"
							? 0.5
							: 0;
			// Resource priority halves the action score. Preserve the same four-point example weight.
			const action =
				score +
				(list[item.index].readmeRoute ? 8 : 0) +
				(item.kind === "matched request" ? 1 : 0) +
				primary +
				(item.route === "POST"
					? 0.5
					: item.route === "GET"
						? 0.25
						: item.route === "DELETE"
							? -1
							: 0);
			const priority = resourceScore(r) + action / 2 - 0.9 * repeatsOfResource;
			return { item, score: action, priority };
		});
		// Select one representative within each resource before competing for
		// slots. Other methods remain eligible on later rounds.
		const best = new Map<string | number, (typeof candidates)[number]>();
		for (const candidate of candidates) {
			const key = candidate.item.profile?.key ?? candidate.item.index;
			const previous = best.get(key);
			if (
				!previous ||
				candidate.score > previous.score ||
				(candidate.score === previous.score &&
					order(candidate.item.index, previous.item.index) < 0)
			)
				best.set(key, candidate);
		}
		const scored = [...best.values()].sort(
			(a, b) => b.priority - a.priority || order(a.item.index, b.item.index),
		);
		const { item, score } = scored[0];
		if (score <= 0 && chosen.length >= 5 && !pool.some((p) => p.base > 0))
			break;
		chosen.push(item);
		const members = groups.get(item.index);
		if (members) {
			for (let i = pool.length - 1; i >= 0; i--)
				if (groups.get(pool[i].index) === members) pool.splice(i, 1);
		} else pool.splice(pool.indexOf(item), 1);
		output.push({
			index: item.index,
			...(members
				? { alternatives: members.filter((i) => i !== item.index) }
				: {}),
			title: list[item.index].title,
			capability: item.group,
			why: item.why,
		});
	}
	return output;
}
