import { isSettled, percentOf, statusText } from "./machine";
import { failureOf, type AssetStage } from "./asset-view";
import {
	cancelFramePoster,
	framePosterOf,
	retryFramePoster,
	type FrameJob,
} from "./frame-jobs.svelte";

export const frameStage = (
	job: FrameJob | undefined,
	now: number,
): AssetStage | null =>
	job && !isSettled(job.state)
		? {
				label:
					job.state.phase === "probing"
						? "Reading the video"
						: statusText(job.state),
				percent: percentOf(job.state),
				elapsedMs: Math.max(0, now - job.since),
			}
		: null;

export const frameFailure = (job: FrameJob | undefined) =>
	job ? failureOf(job.state, job.name.toLowerCase()) : null;

export const frameName = (index: number, clock: string) =>
	`Frame ${index + 1} at ${clock}`;

export const frameWork = (key: string, now: number) => {
	const job = framePosterOf(key);
	return job
		? {
				busy: !isSettled(job.state),
				stage: frameStage(job, now),
				failure: frameFailure(job),
				name: job.name,
				preview: job.preview,
				cancel: () => cancelFramePoster(key),
				retry: () => retryFramePoster(key),
			}
		: null;
};

export { forgetFramePoster } from "./frame-jobs.svelte";
