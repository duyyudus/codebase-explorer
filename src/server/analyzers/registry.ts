import type { Analyzer } from "../../index-model";
import { isNative } from "./native";
import { python } from "./python";
import { isScript, scripts } from "./scripts";
export function analyzerFor(
	path: string,
	native: Analyzer,
): Analyzer | undefined {
	return path.endsWith(".py")
		? python
		: isNative(path)
			? native
			: isScript(path)
				? scripts
				: undefined;
}
