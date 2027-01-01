import { useEffect, useState } from "react";
import { workspaceHeaders } from "../../api/repository";
import type { Guide } from "../../guide";
import { useRepository } from "../../state/repository";
export function useGuide() {
	const { repo } = useRepository();
	const [guide, show] = useState<Guide>();
	const [error, fail] = useState(false);
	const [retry, attempt] = useState(0);

	// biome-ignore lint/correctness/useExhaustiveDependencies: retry and snapshot changes invalidate this local request.
	useEffect(() => {
		const controller = new AbortController();
		show(undefined);
		fail(false);
		fetch("/api/guide", {
			headers: { ...workspaceHeaders(), "x-explorer": "guide" },
			signal: controller.signal,
		})
			.then((r) => {
				if (!r.ok) throw Error();
				return r.json();
			})
			.then((data) => {
				if (!controller.signal.aborted) show(data);
			})
			.catch(() => {
				if (!controller.signal.aborted) fail(true);
			});
		return () => controller.abort();
	}, [repo, retry]);

	return { guide, error, reload: () => attempt(retry + 1) };
}
