import { useEffect, useRef } from "react";

export type SavedEndpoint = {
	id: string;
	name?: string;
	url: string;
	model?: string;
	promptOnly: boolean;
	hasKey: boolean;
};
export type EndpointSettings = Omit<SavedEndpoint, "id" | "name"> & {
	managed: boolean;
	active: string;
	default: string;
	endpoints: SavedEndpoint[];
};
const changes = new EventTarget();
export const endpointChanged = () => changes.dispatchEvent(new Event("change"));

// AI panels show the destination before sharing, so they must drop stale ones.
export function useEndpointChange(reset: () => void) {
	const latest = useRef(reset);
	latest.current = reset;
	useEffect(() => {
		const listener = () => latest.current();
		changes.addEventListener("change", listener);
		return () => changes.removeEventListener("change", listener);
	}, []);
}
