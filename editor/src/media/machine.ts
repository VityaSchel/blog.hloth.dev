import {
	DEAD_MESSAGE,
	NETWORK_MESSAGE,
	type ConversionRoute,
	type JobStatus,
	type UploadResponse,
	type UploadSuccess,
} from "./protocol";
import { isRetryable } from "./error-causes";

export { percentOf, statusText } from "./card";
export { DEAD_MESSAGE, NETWORK_MESSAGE };

export type Working =
	| { phase: "uploading"; loaded: number; total: number }
	| { phase: "queued"; ahead: number }
	| { phase: "probing" }
	| {
			phase: "converting";
			route: ConversionRoute;
			done: number;
			total: number;
	  }
	| { phase: "finishing" };

export type UploadState =
	| { phase: "waiting"; ahead: number }
	| Working
	| { phase: "stalled"; from: Working }
	| { phase: "canceling"; from: Working; slow?: true }
	| { phase: "done"; result: UploadSuccess }
	| {
			phase: "failed";
			message: string;
			detail?: string;
			retry?: boolean;
			http?: number;
	  }
	| { phase: "canceled" };

export type UploadEvent =
	| { type: "wait"; ahead: number }
	| { type: "start"; size: number }
	| { type: "stall" }
	| { type: "dead" }
	| { type: "bytes"; loaded: number; total: number }
	| { type: "job"; status: JobStatus }
	| { type: "response"; response: UploadResponse }
	| { type: "network"; message?: string }
	| { type: "cancel" }
	| { type: "slow" };

const TERMINAL = new Set(["done", "failed", "canceled"]);

export const isSettled = (state: UploadState) => TERMINAL.has(state.phase);

export const stageOf = (state: UploadState) =>
	state.phase === "stalled" || state.phase === "canceling" ? state.from : state;

const bytesSent = (stage: Working) =>
	stage.phase !== "uploading" || stage.loaded >= stage.total;

export const isWorking = (state: UploadState) => {
	const stage = stageOf(state);
	return (
		stage.phase === "queued" ||
		stage.phase === "probing" ||
		stage.phase === "converting" ||
		(stage.phase === "uploading" &&
			stage.total > 0 &&
			stage.loaded >= stage.total)
	);
};

export const isStalled = (state: UploadState) => state.phase === "stalled";

export const canCancel = (state: UploadState) =>
	!isSettled(state) && state.phase !== "canceling";

export const canRetry = (state: UploadState) =>
	(state.phase === "failed" && isRetryable(state)) ||
	state.phase === "canceled" ||
	isStalled(state);

const fromJob = (stage: Working, status: JobStatus): Working => {
	const { progress } = status;
	if (status.phase === "queued")
		return { phase: "queued", ahead: status.ahead };
	if (status.phase === "probing") return { phase: "probing" };
	if (status.phase === "finishing") return { phase: "finishing" };
	if (progress?.phase === "converting")
		return {
			phase: "converting",
			route: progress.route,
			done: progress.done,
			total: progress.total,
		};
	return stage;
};

const settle = (response: UploadResponse): UploadState => {
	if (response.status === "ok") return { phase: "done", result: response };
	if (response.canceled) return { phase: "canceled" };
	return {
		phase: "failed",
		message: response.message,
		...(response.detail ? { detail: response.detail } : {}),
		...(response.retry === false ? { retry: false } : {}),
		...(response.http ? { http: response.http } : {}),
	};
};

const ENDING = new Set(["response", "network", "dead"]);

const whileCanceling = (
	state: Extract<UploadState, { phase: "canceling" }>,
	event: UploadEvent,
): UploadState => {
	if (event.type === "slow") return { ...state, slow: true };
	if (event.type === "job")
		return TERMINAL.has(event.status.phase)
			? { phase: "canceled" }
			: { ...state, from: fromJob(state.from, event.status) };
	return ENDING.has(event.type) ? { phase: "canceled" } : state;
};

const whileLive = (stage: Working, event: UploadEvent, state: UploadState) => {
	switch (event.type) {
		case "stall":
			return { phase: "stalled", from: stage } as const;
		case "bytes":
			return stage.phase === "uploading"
				? ({
						phase: "uploading",
						loaded: event.loaded,
						total: event.total,
					} as const)
				: state;
		case "job":
			return fromJob(stage, event.status);
		case "cancel":
			return bytesSent(stage)
				? ({ phase: "canceling", from: stage } as const)
				: ({ phase: "canceled" } as const);
		default:
			return state;
	}
};

export const transition = (
	state: UploadState,
	event: UploadEvent,
): UploadState => {
	if (event.type === "wait") return { phase: "waiting", ahead: event.ahead };
	if (event.type === "start")
		return { phase: "uploading", loaded: 0, total: event.size };
	if (isSettled(state)) return state;
	if (state.phase === "canceling") return whileCanceling(state, event);
	if (state.phase === "waiting")
		return event.type === "cancel" ? { phase: "canceled" } : state;
	if (event.type === "response") return settle(event.response);
	if (event.type === "network")
		return { phase: "failed", message: event.message ?? NETWORK_MESSAGE };
	if (event.type === "dead") return { phase: "failed", message: DEAD_MESSAGE };
	return whileLive(stageOf(state) as Working, event, state);
};
