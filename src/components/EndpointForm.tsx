import { useState } from "react";
import type { SavedEndpoint } from "../state/endpoint";

export function EndpointForm({
	saved,
	busy,
	error,
	save,
	cancel,
}: {
	saved?: SavedEndpoint;
	busy: boolean;
	error: string;
	save: (settings: object) => void;
	cancel: () => void;
}) {
	const [name, setName] = useState(saved?.name ?? "");
	const [url, setUrl] = useState(saved?.url ?? "");
	const [model, setModel] = useState(saved?.model ?? "");
	const [key, setKey] = useState("");
	const [forget, setForget] = useState(false);
	const [promptOnly, setPromptOnly] = useState(!!saved?.promptOnly);
	return (
		<form
			className="modelSettings"
			onSubmit={(e) => {
				e.preventDefault();
				save({
					id: saved?.id,
					name,
					url,
					model,
					key,
					keepKey: !!saved?.hasKey && !forget,
					promptOnly,
				});
			}}
		>
			<h2>{saved ? "Edit endpoint" : "Add endpoint"}</h2>
			<label>
				Name
				<input
					type="text"
					disabled={busy}
					maxLength={60}
					placeholder="Optional"
					value={name}
					onChange={(e) => setName(e.target.value)}
				/>
			</label>
			<label>
				Endpoint URL
				<input
					type="url"
					required
					disabled={busy}
					placeholder="https://openrouter.ai/api/v1"
					value={url}
					onChange={(e) => setUrl(e.target.value)}
				/>
			</label>
			<label>
				Model ID
				<input
					type="text"
					spellCheck={false}
					disabled={busy}
					maxLength={256}
					placeholder="Blank to choose from the server's list"
					value={model}
					onChange={(e) => setModel(e.target.value)}
				/>
			</label>
			<label>
				API key
				<input
					type="password"
					autoComplete="off"
					disabled={busy || forget}
					placeholder={saved?.hasKey ? "Saved. Type to replace" : "Optional"}
					value={key}
					onChange={(e) => setKey(e.target.value)}
				/>
			</label>
			{saved?.hasKey && (
				<label className="check">
					<input
						type="checkbox"
						disabled={busy}
						checked={forget}
						onChange={(e) => {
							setForget(e.target.checked);
							setKey("");
						}}
					/>
					Remove the saved key
				</label>
			)}
			<label className="check">
				<input
					type="checkbox"
					disabled={busy}
					checked={promptOnly}
					onChange={(e) => setPromptOnly(e.target.checked)}
				/>
				Model does not support JSON schema output
			</label>
			<small>
				The key is saved as plain text in your user folder on this computer,
				outside the project, and is not sent back to the browser.
			</small>
			{error && <p role="alert">{error}</p>}
			<div className="actions">
				<button type="button" disabled={busy} onClick={cancel}>
					Cancel
				</button>
				<button type="submit" disabled={busy}>
					Save
				</button>
			</div>
		</form>
	);
}
