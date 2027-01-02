export type Location = {
	path: string;
	line: number;
	label: string;
	router?: string;
	routePaths?: string[];
	routeSuffix?: string;
	routeScope?: string;
};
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
	purposeSignal?:
		| "method"
		| "operation"
		| "example"
		| "constructor"
		| "interface"
		| "topic";
	documented?: boolean;
	documentationLink?: boolean;
	publicApi?: boolean;
	publicCalls?: number;
	handlerCalls?: number;
	overviewResource?: { mentions: number; paired: boolean };
	packageTarget?: boolean;

	capability?: string;
	internal?: boolean;
	readmeRoute?: boolean;
	resource?: {
		key: string;
		name: string;
		shape: "collection" | "member" | "child" | "action";
		methods: number;
		members: number;
		operations: number;
		related: number;
		mentioned: boolean;
		restricted: boolean;
		clients: number;
	};
	title: string;
	entry: Location & { via?: Location };
	reason: string;
	steps: (Location & { via?: Location })[];
};
export type PickedWorkflow = {
	alternatives?: number[];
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
