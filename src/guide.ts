export type Location = { path: string; line: number; label: string };
export type Guide = {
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
