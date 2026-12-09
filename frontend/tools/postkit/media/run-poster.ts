import { mkdir, rm } from "node:fs/promises";
import { isCanceled } from "./cancel";
import type { HdrPoster } from "./plan";

export type PosterFallback = (error: unknown) => void;

export const warnPosterFallback: PosterFallback = (error) =>
	console.warn(
		`postkit: HDR poster failed, writing a plain poster instead\n${
			error instanceof Error ? error.message : String(error)
		}`,
	);

type PosterRun = {
	hdrPoster?: HdrPoster;
	fallback: string[];
	runCommand: (command: string[]) => Promise<unknown>;
	signal?: AbortSignal;
	onFallback?: PosterFallback;
};

export const runPoster = async ({
	hdrPoster,
	fallback,
	runCommand,
	signal,
	onFallback = warnPosterFallback,
}: PosterRun) => {
	if (!hdrPoster) return runCommand(fallback);
	try {
		await mkdir(hdrPoster.scratch, { recursive: true });
		for (const command of hdrPoster.commands) await runCommand(command);
	} catch (error) {
		if (isCanceled(error) || signal?.aborted) throw error;
		onFallback(error);
		await runCommand(fallback);
	} finally {
		await rm(hdrPoster.scratch, { recursive: true, force: true });
	}
};
