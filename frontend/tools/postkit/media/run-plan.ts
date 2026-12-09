import { mkdir, rm, stat } from "node:fs/promises";
import { runOrThrow } from "./toolchain";
import { throwIfAborted } from "./cancel";
import { HDR_PAIR, hdrPairBinary } from "./hdr/pair";
import { stepCeiling, withinCeiling, type CeilingOf } from "./step-ceiling";
import { runPoster, type PosterFallback } from "./run-poster";
import type { HdrPlan, Plan, ShrinkSteps } from "./plan";

export type StepReport = (done: number, total: number, step: string) => void;

export type RunOptions = {
	signal?: AbortSignal;
	onStep?: StepReport;
	ceiling?: CeilingOf;
	onPosterFallback?: PosterFallback;
};

type Step = (
	command: string[],
	step: string,
	signal?: AbortSignal,
) => Promise<unknown>;

const widthLabel = (width: number | null) =>
	width === null ? "full size" : `${width} px`;

export const stepsOf = (plan: Plan): string[] => {
	if (plan.kind === "hdr")
		return (plan.widths ?? plan.jobs.map(() => null)).map(widthLabel);
	if (plan.kind === "video") return ["AV1", "HEVC", "poster"];
	return ["decoding", "encoding"];
};

const usesPair = (commands: string[][]) =>
	commands.some(([tool]) => tool === HDR_PAIR);

const resolver = async (commands: string[][]) => {
	const binary = usesPair(commands) ? await hdrPairBinary() : HDR_PAIR;
	return ([tool, ...rest]: string[]) => [
		tool === HDR_PAIR ? binary : tool,
		...rest,
	];
};

const runHdr = async (
	plan: HdrPlan,
	{ signal, onStep, ceiling = stepCeiling }: RunOptions,
) => {
	const resolve = await resolver(plan.jobs.flat());
	const steps = stepsOf(plan);
	const limit = ceiling(plan);
	await mkdir(plan.scratch, { recursive: true });
	const failure = new AbortController();
	const stop = AbortSignal.any([failure.signal, ...(signal ? [signal] : [])]);
	let done = 0;
	const runJob = async (job: string[][], index: number) => {
		try {
			await withinCeiling(steps[index], limit, stop, async (bounded) => {
				for (const command of job) {
					if (bounded.aborted) return;
					await runOrThrow(resolve(command), bounded);
				}
			});
			onStep?.(++done, steps.length, steps[index]);
		} catch (error) {
			failure.abort();
			throw error;
		}
	};
	const jobs = plan.jobs.map(runJob);
	try {
		await Promise.all(jobs);
	} finally {
		await Promise.allSettled(jobs);
		await rm(plan.scratch, { recursive: true, force: true });
	}
	throwIfAborted(signal);
};

const sizeOf = async (file: string) => (await stat(file)).size;

const shrink = async (
	output: string,
	steps: ShrinkSteps | undefined,
	runCommand: (command: string[]) => Promise<unknown>,
) => {
	if (!steps) return;
	const budget = await sizeOf(steps.source);
	for (const command of steps.commands) {
		if ((await sizeOf(output)) < budget) return;
		await runCommand(command);
	}
};

const runSequence = async (
	plan: Exclude<Plan, HdrPlan>,
	{ signal, onStep, ceiling = stepCeiling, onPosterFallback }: RunOptions,
) => {
	const resolve = await resolver(plan.commands);
	const steps = stepsOf(plan);
	const limit = ceiling(plan);
	const runStep: Step = (command, step, outer) =>
		withinCeiling(step, limit, outer, (bounded) =>
			runOrThrow(resolve(command), bounded),
		);
	const scratch = plan.kind === "still" ? plan.scratch : undefined;
	if (scratch) await mkdir(scratch, { recursive: true });
	try {
		for (const [index, command] of plan.commands.entries()) {
			const runCommand = (argv: string[]) =>
				runStep(argv, steps[index] ?? "encoding", signal);
			if (plan.kind === "video" && command.at(-1) === plan.posterOutput)
				await runPoster({
					hdrPoster: plan.hdrPoster,
					fallback: command,
					runCommand,
					signal,
					onFallback: onPosterFallback,
				});
			else await runCommand(command);
			if (plan.kind === "video") {
				const output = command.at(-1) ?? "";
				await shrink(output, plan.shrink?.[output], runCommand);
			}
			onStep?.(index + 1, steps.length, steps[index]);
		}
		if (plan.kind === "still")
			await shrink(plan.output, plan.shrink, (argv) =>
				runStep(argv, "encoding", signal),
			);
	} finally {
		if (scratch) await rm(scratch, { recursive: true, force: true });
	}
};

export const runPlan = async (plan: Plan, options: RunOptions = {}) =>
	plan.kind === "hdr" ? runHdr(plan, options) : runSequence(plan, options);
