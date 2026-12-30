import { type Card, type Point, stride } from "./layout"; // Internal column gutters line up with the spaces between packages.
// Cross intervening tracks in their nearest clear horizontal gap.
export function route(
	cards: Card[],
	points: Map<string, Point>,
	source: string,
	target: string,
	incoming: boolean,
) {
	const a = points.get(source),
		b = points.get(target);
	if (!a || !b) throw Error("Invisible dependency endpoint");
	const same = a.x === b.x || a.x + a.w === b.x + b.w;
	let side = a.x < b.x ? 1 : -1;
	if (same) side = a.w === b.w ? (incoming ? -1 : 1) : a.x === b.x ? -1 : 1;
	const end = same ? side : -side;
	const pad = incoming ? 22 : 14;
	const x = a.x + (side > 0 ? a.w : 0),
		z = b.x + (end > 0 ? b.w : 0);
	let rail = x + side * pad;
	const finish = z + end * pad;
	let d = `M${x} ${a.mid} H${rail}`;
	if (!same) {
		const direction = Math.sign(finish - rail);
		const startY = (a.mid + b.mid) / 2;
		// Use a separate crossing height per track so a tall card in one
		// column doesn't send the entire line to the top of the repository.
		while (Math.abs(finish - rail) > stride / 2) {
			const center = rail + (direction * stride) / 2;
			let y = startY;
			for (const card of cards) {
				if (center < card.x || center > card.x + card.w) continue;
				const above = card.y - pad,
					below = card.y + card.h + pad;
				if (y > above && y < below) {
					y = y - above < below - y ? above : below;
					break;
				}
			}
			rail += direction * stride;
			d += ` V${y} H${rail}`;
		}
		if (finish !== rail) d += ` V${startY} H${finish}`;
	}
	return `${d} V${b.mid} H${z}`;
}
