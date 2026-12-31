import { workspaceHeaders } from "./repository";
export async function intelligence<T>(
	body: object,
	signal: AbortSignal,
): Promise<T> {
	const res = await fetch("/api/explain", {
		method: "POST",
		signal,
		headers: {
			...workspaceHeaders(),
			"x-explorer": "explain",
			"content-type": "application/json",
		},
		body: JSON.stringify(body),
	});
	const data = await res.json();
	if (!res.ok)
		throw Error(data.message || "Reopen the repository and try again.");
	return data;
}
