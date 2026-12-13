import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { combineSupportsJobs, run, runOrThrow } from "../toolchain";
import { throwIfAborted } from "../cancel";
import { assertDecodes } from "../decode";
import { verify } from "../verify";
import { probeStreams } from "../streams";
import { runPoster, warnPosterFallback } from "../run-poster";
import { STILL_CEILING, withinCeiling } from "../step-ceiling";
import { defaultSettings, type EncodeSettings } from "../plan";
import { Rejected, type ProgressReport } from "../progress";
import { framePosterPlan } from "./plan";
import { posterName } from "./naming";
import { pickSource, type PickedSource } from "./source";
import { frameTimes, millisecondsOf, seekArgs } from "./times";

export { posterMilliseconds, storedUpload } from "./naming";
export { frameAt, frameTimes, millisecondsOf } from "./times";

export type FrameJob = {
	webm: string;
	upload: string | null;
	directory: string;
	stem: string;
	index: number;
	settings?: EncodeSettings;
	signal?: AbortSignal;
	onProgress?: ProgressReport;
};

export type FramePoster = PickedSource & {
	file: string;
	index: number;
	milliseconds: number;
	hdr: boolean;
};

const converting = (done: number, step: string) =>
	({ phase: "converting", route: "poster", done, total: 2, step }) as const;

const checked = async (file: string) => {
	await run(["xattr", "-c", file]);
	await assertDecodes([file], true);
	const { clean, findings } = await verify(file);
	if (!clean)
		throw new Error(
			`postkit: refusing to keep output with metadata: ${findings.map((finding) => finding.tag).join(", ")}`,
		);
};

const publish = async (file: string, target: string) => {
	if (existsSync(target)) return;
	await mkdir(path.dirname(target), { recursive: true });
	try {
		await rename(file, target);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "EXDEV") throw error;
		await copyFile(file, target);
	}
};

export const posterFromFrame = async ({
	webm,
	upload,
	directory,
	stem,
	index,
	settings = defaultSettings,
	signal,
	onProgress,
}: FrameJob): Promise<FramePoster> => {
	onProgress?.({ phase: "probing" });
	const times = await frameTimes(webm, signal);
	if (!Number.isInteger(index) || index < 0 || index >= times.length)
		throw new Rejected(
			`The video has ${times.length} frames, so frame ${index + 1} doesn't exist. Reopen the picker and choose again.`,
		);
	const scratch = await mkdtemp(path.join(tmpdir(), "postkit-frame-"));
	try {
		onProgress?.(converting(0, "matching the frame"));
		const picked = await pickSource({
			webm,
			upload,
			times,
			index,
			scratch,
			signal,
		});
		onProgress?.(converting(1, "poster"));
		const streams = await probeStreams(picked.source, signal);
		const name = posterName(stem, millisecondsOf(times, index));
		const staged = path.join(scratch, name);
		const plan = framePosterPlan({
			input: seekArgs(picked.source, picked.at),
			output: staged,
			transfer: streams?.transfer,
			settings,
			scratch: path.join(scratch, "hdr"),
			capabilities: {
				combineJobs: !!streams?.transfer && (await combineSupportsJobs()),
			},
		});
		let plain = !plan.hdrPoster;
		await runPoster({
			hdrPoster: plan.hdrPoster,
			fallback: plan.fallback,
			signal,
			onFallback: (error) => {
				plain = true;
				warnPosterFallback(error);
			},
			runCommand: (argv) =>
				withinCeiling("poster", STILL_CEILING, signal, (bounded) =>
					runOrThrow(argv, bounded),
				),
		});
		await checked(staged);
		throwIfAborted(signal);
		onProgress?.({ phase: "finishing" });
		await publish(staged, path.join(directory, name));
		return {
			...picked,
			file: name,
			index,
			milliseconds: millisecondsOf(times, index),
			hdr: !plain,
		};
	} finally {
		await rm(scratch, { recursive: true, force: true });
	}
};
