import { canRetry, isSettled, type UploadState } from "./machine";
import { errorCause, type ErrorCause } from "./error-causes";
import {
	CANCEL_SLOW_MS,
	CANCEL_SLOW_TITLE,
	percentOf,
	segmentOf,
	sizedBox,
	stageLine,
	type PreviewSize,
	type Segment,
	type SizedBox,
} from "./card";

export type CardLook = "row" | "sized" | "tile";
export type CancelControl = "enabled" | "almost-done" | "spinner" | "none";

export type CardView = {
	tone: "working" | "stalled" | "canceling" | "slow" | "failed" | "settled";
	stage: string;
	percent: number | null;
	segment: Segment | null;
	busy: boolean;
	focusable: boolean;
	cancel: CancelControl;
	retry: boolean;
	alert: (ErrorCause & { log: string }) | null;
};

type Source = { name: string; state: UploadState };

const SLOW_CAUSE = `No word that the job stopped within ${CANCEL_SLOW_MS / 1000} s.`;

const toneOf = (state: UploadState): CardView["tone"] => {
	if (state.phase === "canceling") return state.slow ? "slow" : "canceling";
	if (state.phase === "stalled" || state.phase === "failed") return state.phase;
	return isSettled(state) ? "settled" : "working";
};

const cancelOf = (state: UploadState): CancelControl => {
	if (state.phase === "canceling") return state.slow ? "none" : "spinner";
	if (isSettled(state)) return "none";
	return state.phase === "finishing" ? "almost-done" : "enabled";
};

export const failureLog = (state: { message: string; detail?: string }) =>
	[...new Set([state.message, state.detail])].filter(Boolean).join("\n\n");

const alertOf = ({ name, state }: Source): CardView["alert"] => {
	if (state.phase === "canceling" && state.slow)
		return {
			title: CANCEL_SLOW_TITLE,
			cause: SLOW_CAUSE,
			retryable: false,
			actions: ["remove", "details"],
			log: `Canceled ${name}. The dev server didn't report the job as canceled within ${CANCEL_SLOW_MS / 1000} s, so the converter may still be running.`,
		};
	if (state.phase !== "failed") return null;
	return { ...errorCause(state, name), log: failureLog(state) };
};

export const cardView = (source: Source, elapsedMs: number): CardView => {
	const { state } = source;
	const tone = toneOf(state);
	return {
		tone,
		stage: stageLine(state, elapsedMs),
		percent: percentOf(state),
		segment: tone === "working" ? segmentOf(state) : null,
		busy: tone === "working" || tone === "canceling",
		focusable: tone === "working" || tone === "stalled" || tone === "failed",
		cancel: cancelOf(state),
		retry: canRetry(state) && state.phase !== "canceled",
		alert: alertOf(source),
	};
};

export const lookOf = (
	layout: "block" | "tile",
	size: PreviewSize | null,
	name: string,
): { look: CardLook; box: SizedBox | null } => {
	if (layout === "tile") return { look: "tile", box: sizedBox(size) };
	const box = /\.hei[cf]$/i.test(name) ? null : sizedBox(size);
	return { look: box ? "sized" : "row", box };
};
