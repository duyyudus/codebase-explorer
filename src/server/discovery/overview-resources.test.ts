import { expect, test } from "vitest";
import type { Guide, Workflow } from "../../guide";
import { markRouteTopics } from "./overview-resources";
import { rank } from "./ranking";

function handler(subject: string, method = "GET", router = "api"): Workflow {
	const entry = {
		path: subject + "/views.py",
		label: method + " /",
		line: method === "GET" ? 1 : 4,
		router,
	};
	return {
		entry,
		steps: [entry],
		reason: entry.label,
		title: "Handle " + subject,
		handlerCalls: 3,
	};
}
function guide(workflows: Workflow[]): Guide {
	return {
		entries: [],
		reading: [],
		components: [],
		links: [],
		purpose: { line: 2, path: "README.md", text: "Our platform:" },
		workflows,
	};
}
test("introductory prose after a lead-in supports collection roots under arbitrary names", () => {
	for (const resource of ["orchard", "parcel"]) {
		const read = handler(resource),
			write = handler(resource, "POST");
		const g = guide([
			...Array.from({ length: 12 }, (_, i) => handler("area" + i)),
			read,
			write,
		]);
		expect(rank(g).map((p) => p.index)).not.toContain(12);
		markRouteTopics(
			g,
			"# Intro\nOur platform:\n\n> A place for " + resource + "s.",
		);
		expect(read.overviewResource).toEqual({ mentions: 1, paired: true });
		expect(rank(g)[0].index).toBe(12);
		expect(rank(g)[0].why).toContain("Collection GET and POST");
	}
});
test("unpaired roots require repeated paragraphs and signals do not cross scopes or headings", () => {
	const a = handler("orchard"),
		b = handler("orchard", "POST", "other"),
		c = handler("orchard_tools"),
		d = handler("region");
	const nested = handler("orchard");
	nested.entry.label = "GET /{key}/branch";
	const g = guide([a, b, c, d, nested]);
	markRouteTopics(g, "# Intro\nOrchard orchard\n\n## Install\nOrchard region");
	expect(g.workflows?.some((w) => w.overviewResource)).toBe(false);
	markRouteTopics(g, "# Intro\nOrchard\n\nOrchards\n\n```\nregion\n\nregion");
	expect(a.overviewResource).toEqual({ mentions: 2, paired: false });
	expect(c.overviewResource).toBeUndefined();
	expect(d.overviewResource).toBeUndefined();
	expect(nested.overviewResource).toBeUndefined();
});
