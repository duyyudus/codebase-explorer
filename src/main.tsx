import "@xyflow/react/dist/style.css";
import "./style.css";
import { ReactFlowProvider } from "@xyflow/react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Scan } from "./Scan";
import { scan } from "./state/scan";

const root = document.getElementById("root");
if (!root) throw Error("Missing application root");
const app = createRoot(root);
document.documentElement.style.colorScheme =
	localStorage.getItem("theme") === "light" ? "light" : "dark";
async function start(refresh = false) {
	app.render(<Scan />);
	try {
		await scan(refresh, (progress) => app.render(<Scan progress={progress} />));
		app.render(
			<ReactFlowProvider>
				<App />
			</ReactFlowProvider>,
		);
	} catch (error) {
		app.render(
			<Scan
				retry={() => start(true)}
				error={
					error instanceof Error
						? error.message
						: "Check the local server and retry."
				}
			/>,
		);
	}
}
void start();
