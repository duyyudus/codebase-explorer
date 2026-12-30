import type { Snapshot } from "./index-model";
export function language(path: string) {
	if (/\.cuh?$/i.test(path)) return "CUDA";
	if (path.endsWith(".py")) return "Python";
	if (/\.(?:[cm]?js|jsx)$/i.test(path)) return "JavaScript";
	if (/\.(?:[cm]?ts|tsx)$/i.test(path)) return "TypeScript";
	if (path.endsWith(".c")) return "C";
	if (/\.h$/i.test(path)) return "C/C++ header";
	if (/\.(c|cc|cpp|cxx|hh|hpp|hxx|ipp|inl)$/i.test(path)) return "C++";
	return undefined;
}
export function status(repo: Snapshot, path: string) {
	if (!language(path)) return "Tree only";
	if (!Object.hasOwn(repo.analysis, path)) return "Skipped";
	return repo.analysis[path].errors.length ? "Partial" : "Analyzed";
}
export function coverage(repo: Snapshot, path = "") {
	const counts = { Analyzed: 0, Partial: 0, Skipped: 0, "Tree only": 0 };
	const languages = new Map<string, number>();
	let total = 0,
		recovered = 0,
		empty = 0;
	for (const file of repo.files) {
		if (path && !file.startsWith(`${path}/`)) continue;
		total++;
		const state = status(repo, file);
		counts[state]++;
		const a = repo.analysis[file];
		if (state === "Partial" && !a.definitions.length && !a.imports.length)
			empty++;
		if (state === "Analyzed" && a?.recovery?.length) recovered++;
		const lang = language(file);
		if (lang) languages.set(lang, (languages.get(lang) ?? 0) + 1);
	}
	return { counts, total, languages, empty, recovered };
}
