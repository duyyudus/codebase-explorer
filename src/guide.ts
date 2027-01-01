export type Location = { path: string; line: number; label: string };
export const componentName = (path: string) =>
	path.split("/").slice(0, -1).slice(0, 2).join("/") || ".";
export type Interaction = {
	from: string;
	to: string;
	resolved: number;
	probable: number;
	imports: number;
	inferred: number;
	examples: {
		kind: "Resolved" | "Probable" | "Import" | "Inferred";
		source: Location;
		destination: Location;
		count: number;
	}[];
};
export type Component = {
	name: string;
	files: number;
	api: (Location & { reason: string })[];
	interfaces: number;
	example: Location;
};
export type Boundary = { client: Location; handlers: Location[]; sse: boolean };
export type Workflow = {
	capability?: string;
	internal?: boolean;
	title: string;
	entry: Location;
	reason: string;
	steps: (Location & { via?: Location })[];
};
export type PickedWorkflow = {
	index: number;
	title: string;
	capability: string;
	why: string;
};
export type Guide = {
	catalogKey?: string;
	recommendations?: PickedWorkflow[];

	workflows?: Workflow[];
	boundaries?: Boundary[];
	roles?: Record<string, string>;
	components: Component[];
	links: Interaction[];
	purpose?: { text: string; path: string; line: number };
	entries: Location[];
	reading: Location[];
};
export type Overview = {
	model: string;
	summary: string;
	citations: Location[];
	packages: { name: string; summary: string; citations: Location[] }[];
};
