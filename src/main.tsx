import "@xyflow/react/dist/style.css";
import "./style.css";
import { ReactFlowProvider } from "@xyflow/react";
import { App } from "./App";
import { app } from "./state/session";

app.render(
	<ReactFlowProvider>
		<App />
	</ReactFlowProvider>,
);
