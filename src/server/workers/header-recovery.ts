import type { Analysis } from "../../index-model";
import {
	type NativePass,
	type PassTiming,
	prepareNative,
	recoveryPlan,
} from "../analyzers/native";

export const largeSourceBytes = 2 * 1024 * 1024;

type Parser = {
	analyze: (
		source: string,
		path: string,
		pass: NativePass,
	) => Promise<Analysis>;
};
type Job = {
	run: (parser: Parser) => Promise<Analysis>;
	result?: Promise<Analysis | undefined>;
};

// One large header at a time can offer up to two retries to the file pool.
// Helpers only run individual parser passes and never wait for other workers.
export class HeaderRecovery {
	private busy = false;
	private pending: Job[] = [];
	constructor(
		private annotations: Set<string>,
		private trace?: (event: PassTiming) => void,
	) {}
	claim(parser: Parser) {
		const job = this.pending.shift();
		if (!job) return;
		// Failure is local to the helper. The owner retries required passes in order.
		job.result = job.run(parser).catch(() => undefined);
		return job.result;
	}
	analyze(parser: Parser, source: string, path: string) {
		if (
			this.busy ||
			!/\.h$/i.test(path) ||
			Buffer.byteLength(source) < largeSourceBytes
		)
			return;
		this.busy = true;
		return this.recover(parser, source, path).finally(() => {
			this.pending = [];
			this.busy = false;
		});
	}
	private async recover(owner: Parser, source: string, path: string) {
		const input = prepareNative(source, path);
		const original = await owner.analyze(input, path, {
			grammar: "cpp",
			label: "Original cpp",
		});
		if (!original.errors.length) return original;
		const plan = recoveryPlan(
			input,
			path,
			original,
			this.annotations,
			this.trace,
		);
		const jobs: Job[] = plan.candidates.map(({ input, grammar, label }) => ({
			run: (p) => p.analyze(input, path, { grammar, label }),
		}));
		this.pending = jobs.slice(1);
		for (const [i, job] of jobs.entries()) {
			// Withdraw unclaimed work synchronously before yielding. Even the final
			// remaining worker can always finish without another lane polling the queue.
			if (this.pending[0] === job) this.pending.shift();
			const result = job.result ? await job.result : undefined;
			const candidate = result ?? (await job.run(owner));
			if (plan.accept(candidate, plan.candidates[i].label)) break;
		}
		return plan.finish();
	}
}
