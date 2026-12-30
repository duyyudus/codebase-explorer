import { fork } from "node:child_process";
import type { Analysis } from "../../index-model";
import type { NativePass } from "../analyzers/native";

// Each process owns its native grammar registry and handles one request at a time.
export function parserProcess(annotations: string[]) {
	const child = fork(new URL("./worker.ts", import.meta.url), annotations, {
		execArgv: ["--import", "tsx"],
		serialization: "advanced",
	});
	let pending:
		| { resolve: (value: Analysis) => void; reject: (reason: Error) => void }
		| undefined;
	let stopped = false;
	function stop() {
		stopped = true;
		pending?.reject(Error("Parser process stopped"));
		pending = undefined;
	}
	child.on("exit", stop);
	child.on("disconnect", stop);
	child.on("error", stop);
	child.on(
		"message",
		({ data, error }: { data?: Analysis; error?: string }) => {
			if (data) pending?.resolve(data);
			else pending?.reject(Error(error));
			pending = undefined;
		},
	);
	return {
		get stopped() {
			return stopped;
		},
		analyze(source: string, path: string, pass?: NativePass) {
			return new Promise<Analysis>((resolve, reject) => {
				if (pending) return reject(Error("Parser already busy"));
				pending = { resolve, reject };
				if (stopped) return stop();
				child.send({ source, path, pass }, (err) => {
					if (err) stop();
				});
			});
		},
		close() {
			child.kill();
		},
	};
}
