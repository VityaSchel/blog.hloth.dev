import { copyFile, mkdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { run } from "./toolchain";
import { throwIfAborted } from "./cancel";
import { verify } from "./verify";
import { assertDecodes } from "./decode";
import { checkGainMaps, type HeadroomCheck } from "./hdr/gain-map";
import { runPlan, type RunOptions } from "./run-plan";
import type { Plan } from "./plan";

type ExecuteOptions = RunOptions & {
	quarantineDirectory: string;
	publishDirectory: string;
	decodes?: (files: string[], served: boolean) => Promise<void>;
	gainMaps?: (files: string[], check: HeadroomCheck) => Promise<void>;
};

const outputsOf = (plan: Plan): string[] => {
	if (plan.kind === "video")
		return [plan.output, plan.hevcOutput, plan.posterOutput];
	if (plan.kind === "hdr") return plan.outputs;
	return [plan.output];
};

const discard = (outputs: string[]) =>
	Promise.all(outputs.map((file) => rm(file, { force: true })));

const encode = async (
	plan: Plan,
	outputs: string[],
	{
		decodes = assertDecodes,
		gainMaps = checkGainMaps,
		...options
	}: Omit<ExecuteOptions, "publishDirectory" | "quarantineDirectory">,
) => {
	try {
		await runPlan(plan, options);
		await run(["xattr", "-c", ...outputs]);
		if (plan.kind === "hdr") await gainMaps(outputs, plan.headroom);
		await decodes(outputs, plan.kind !== "still");
		const verifications = await Promise.all(
			outputs.map((output) => verify(output)),
		);
		if (verifications.some((result) => !result.clean)) {
			const leaks = verifications
				.flatMap((result) => result.findings.map((finding) => finding.tag))
				.join(", ");
			throw new Error(
				`postkit: refusing to keep output with metadata: ${leaks}`,
			);
		}
	} catch (error) {
		await discard(outputs);
		throw error;
	}
};

const moveInto = async (
	file: string,
	directory: string,
	name = path.basename(file),
) => {
	const target = path.join(directory, name);
	try {
		await rename(file, target);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "EXDEV") throw error;
		await copyFile(file, target);
		await rm(file, { force: true });
	}
	return target;
};

export const execute = async (
	plan: Plan,
	source: string,
	{ quarantineDirectory, publishDirectory, ...options }: ExecuteOptions,
): Promise<string[]> => {
	const staged = outputsOf(plan);
	await mkdir(path.dirname(staged[0]), { recursive: true });
	await encode(plan, staged, options);
	if (options.signal?.aborted) {
		await discard(staged);
		throwIfAborted(options.signal);
	}
	await mkdir(publishDirectory, { recursive: true });
	const outputs = await Promise.all(
		staged.map((file) => moveInto(file, publishDirectory)),
	);

	await mkdir(quarantineDirectory, { recursive: true });
	await moveInto(
		source,
		quarantineDirectory,
		`${path.parse(staged[0]).name}-${path.basename(source)}`,
	);
	return outputs;
};
