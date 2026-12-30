import type { Row } from "../../graph/tree";

// FNV-1a provides a stable preference independent of layout and selection.
function preferredHue(path: string) {
	let hash = 2166136261;
	for (let i = 0; i < path.length; i++)
		hash = Math.imul(hash ^ path.charCodeAt(i), 16777619);
	return (hash >>> 0) % 360;
}

// Both themes use the same chroma and hue, with a common lightness shift.
// That preserves pairwise OKLab distances when switching themes.
const tones = [
	[51, 0.13],
	[43, 0.09],
	[59, 0.16],
] as const;
const candidates = tones.flatMap(([light, c]) =>
	Array.from({ length: 360 }, (_, hue) => {
		const angle = (hue * Math.PI) / 180;
		return { light, c, hue, a: c * Math.cos(angle), b: c * Math.sin(angle) };
	}),
);

export function packageColors(roots: Row[]) {
	const result = new Map<string, string>();
	// Assign directories before loose files so adding a README cannot recolor packages.
	const sorted = [...roots].sort(
		(a, b) =>
			Number(!!b.count) - Number(!!a.count) ||
			(a.path < b.path ? -1 : a.path > b.path ? 1 : 0),
	);
	const distances = new Float64Array(candidates.length);
	const occurrences = new Map<number, number>();
	for (const { path } of sorted) {
		if (result.size % 360 === 0) distances.fill(Infinity);
		// Rotate repeated path hashes by roughly the golden angle.
		const seed = preferredHue(path);
		const occurrence = occurrences.get(seed) ?? 0;
		occurrences.set(seed, occurrence + 1);
		const preferred = (seed + occurrence * 137) % 360;
		let best = preferred,
			score = -Infinity;
		for (const [i, tone] of candidates.entries()) {
			const delta = Math.abs(tone.hue - preferred);
			// Keep the preferred hue when it is already well separated. Otherwise
			// favor the largest remaining gap, using path proximity to break ties.
			const value =
				Math.min(0.105, distances[i]) -
				(0.012 * Math.min(delta, 360 - delta)) / 180;
			if (value > score) {
				best = i;
				score = value;
			}
		}
		const chosen = candidates[best];
		const { light, c, hue } = chosen;
		result.set(
			path,
			`light-dark(oklch(${light}% ${c} ${hue}), oklch(${light + 26}% ${c} ${hue}))`,
		);
		for (const [i, tone] of candidates.entries()) {
			if (tone.hue === hue) {
				distances[i] = -Infinity;
				continue;
			}
			const delta = Math.abs(tone.hue - hue);
			const distance = Math.sqrt(
				((tone.light - light) / 100) ** 2 +
					(tone.a - chosen.a) ** 2 +
					(tone.b - chosen.b) ** 2,
			);
			distances[i] = Math.min(
				distances[i],
				distance,
				Math.min(delta, 360 - delta) * 0.012,
			);
		}
	}
	return result;
}
