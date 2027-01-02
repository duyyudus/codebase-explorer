import { settingsName } from "../intelligence";
import { openSettings } from "../state/endpoint";

// Errors that the endpoint settings can fix name them in their message.
export function AiError({ message }: { message: string }) {
	return (
		<div role="alert">
			<p>{message}</p>
			{message.includes(settingsName) && (
				<button type="button" onClick={openSettings}>
					Open {settingsName}
				</button>
			)}
		</div>
	);
}
