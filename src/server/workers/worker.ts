import {
	type NativePass,
	nativeAnalyzer,
	type PassTiming,
	parsePass,
} from "../analyzers/native";
import { analyzerFor } from "../analyzers/registry";

const passes: PassTiming[] | undefined = process.env.EXPLORER_TRACE_DIR
	? []
	: undefined;
const trace = passes ? (event: PassTiming) => passes.push(event) : undefined;
const native = nativeAnalyzer(new Set(process.argv.slice(2)), trace);
process.on(
	"message",
	({
		path,
		source,
		pass,
	}: {
		path: string;
		source: string;
		pass?: NativePass;
	}) => {
		try {
			if (passes) passes.length = 0;
			const analyzer = analyzerFor(path, native);
			if (!analyzer) throw Error("Unknown source type");
			process.send?.({
				data: pass
					? parsePass(source, path, pass, trace)
					: analyzer.analyze(source, path),
				passes,
			});
		} catch (error) {
			process.send?.({
				error: error instanceof Error ? error.message : "Analysis failed",
			});
		}
	},
);
