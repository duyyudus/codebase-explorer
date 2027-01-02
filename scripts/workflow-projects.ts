import fresh from "./action-projects.json";
import frameworkProjects from "./framework-projects.json";
import holdouts from "./group-projects.json";
import projects from "./public-projects.json";
import additional from "./purpose-ai-projects.json";
import purposeProjects from "./purpose-projects.json";
import independent from "./relevance-holdout.json";
import relevance from "./relevance-projects.json";
import resourceHoldout from "./resource-holdout.json";
import resourceProjects from "./resource-projects.json";
import usageProjects from "./usage-projects.json";
export const existing = [
	...projects,
	...fresh,
	...holdouts,
	...relevance,
	...independent,
	...resourceProjects,
	...resourceHoldout,
	...usageProjects,
	...frameworkProjects,
	...purposeProjects,
];
export const validation = additional;
