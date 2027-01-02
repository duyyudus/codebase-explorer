import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { intelligence } from "../api/intelligence";
import {
	type EndpointSettings,
	endpointChanged,
	type SavedEndpoint,
} from "../state/endpoint";
import { EndpointForm } from "./EndpointForm";

const title = (e: SavedEndpoint) => e.name || new URL(e.url).host;

export function ModelSettings({ close }: { close: () => void }) {
	const ref = useRef<HTMLDialogElement>(null);
	const [info, load] = useState<EndpointSettings>();
	const [editing, edit] = useState<SavedEndpoint | "new">();
	const [removing, confirm] = useState("");
	const [busy, wait] = useState(true);
	const [error, fail] = useState("");
	useLayoutEffect(() => {
		const d = ref.current;
		d?.showModal();
		return () => d?.close();
	}, []);
	useEffect(() => {
		const controller = new AbortController();
		intelligence<EndpointSettings>({ action: "settings" }, controller.signal)
			.then(load)
			.catch((e) => {
				if (!controller.signal.aborted)
					fail(e instanceof Error ? e.message : "Could not load settings.");
			})
			.finally(() => {
				if (!controller.signal.aborted) wait(false);
			});
		return () => controller.abort();
	}, []);
	async function change(body: object) {
		wait(true);
		fail("");
		try {
			const next = await intelligence<EndpointSettings>(
				body,
				new AbortController().signal,
			);
			const current = (s?: EndpointSettings) =>
				s && JSON.stringify(s.endpoints.find((e) => e.id === s.active));
			// Unrelated edits keep results that are already on screen.
			if (current(next) !== current(info)) endpointChanged();
			load(next);
			edit(undefined);
			confirm("");
		} catch (e) {
			fail(e instanceof Error ? e.message : "Could not save settings.");
		} finally {
			wait(false);
		}
	}
	function show(next?: SavedEndpoint | "new") {
		fail("");
		confirm("");
		edit(next);
	}
	return (
		<dialog ref={ref} aria-label="AI model settings" onCancel={close}>
			{editing ? (
				<EndpointForm
					saved={editing === "new" ? undefined : editing}
					busy={busy}
					error={error}
					save={(settings) => void change({ action: "configure", settings })}
					cancel={() => show()}
				/>
			) : (
				<div className="modelSettings">
					<h2>AI models</h2>
					<p>
						Choose the OpenAI-compatible endpoint for every AI panel. Nothing is
						shared until you confirm a request in a panel. Benchmark scripts use
						the default endpoint, whichever one is selected here.
					</p>
					{info?.managed && (
						<p role="status">
							Using {info.url}, set by EXPLORER_LLM environment variables.
							Remove them and restart to manage endpoints here.
						</p>
					)}
					<div className="endpoints">
						{info?.endpoints.map((e) => (
							<div key={e.id}>
								<label className="choice">
									<input
										type="radio"
										name="endpoint"
										aria-label={title(e)}
										disabled={busy}
										checked={e.id === info.active}
										onChange={() =>
											void change({ action: "activate", id: e.id })
										}
									/>
									<span>
										<b>
											{title(e)}
											{e.id === info.default ? " · Default" : ""}
										</b>
										<small>{e.url}</small>
										<small>
											{e.model ?? "Model chosen in each panel"}
											{e.hasKey ? " · Key saved" : ""}
										</small>
									</span>
								</label>
								{removing === e.id ? (
									<>
										<button
											type="button"
											disabled={busy}
											aria-label={`Confirm removing ${title(e)}`}
											onClick={() =>
												void change({ action: "remove", id: e.id })
											}
										>
											Remove endpoint{e.hasKey ? " and key" : ""}
										</button>
										<button
											type="button"
											disabled={busy}
											aria-label={`Keep ${title(e)}`}
											onClick={() => confirm("")}
										>
											Keep
										</button>
									</>
								) : (
									<>
										{e.id !== info.default && (
											<button
												type="button"
												disabled={busy}
												aria-label={`Make ${title(e)} the default`}
												onClick={() =>
													void change({ action: "default", id: e.id })
												}
											>
												Make default
											</button>
										)}
										<button
											type="button"
											disabled={busy}
											aria-label={`Edit ${title(e)}`}
											onClick={() => show(e)}
										>
											Edit
										</button>
										<button
											type="button"
											disabled={
												busy || e.id === info.active || e.id === info.default
											}
											title={
												e.id === info.active
													? "Select another endpoint first"
													: e.id === info.default
														? "Make another endpoint the default first"
														: undefined
											}
											aria-label={`Remove ${title(e)}`}
											onClick={() => confirm(e.id)}
										>
											Remove
										</button>
									</>
								)}
							</div>
						))}
					</div>
					{error && <p role="alert">{error}</p>}
					<div className="actions">
						{info && !info.managed && (
							<button type="button" disabled={busy} onClick={() => show("new")}>
								Add endpoint
							</button>
						)}
						<button type="button" onClick={close}>
							Close
						</button>
					</div>
				</div>
			)}
		</dialog>
	);
}
