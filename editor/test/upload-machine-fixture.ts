import {
	transition,
	type UploadEvent,
	type UploadState,
	type Working,
} from "../src/media/machine";
import type { JobPhase, JobStatus, UploadSuccess } from "../src/media/protocol";

export const job = (
	phase: JobPhase,
	extra: Partial<JobStatus> = {},
): UploadEvent => ({
	type: "job",
	status: { id: "j", revision: 1, phase, ahead: 0, progress: null, ...extra },
});

export const converting = (
	route: "still" | "hdr" | "video",
	done: number,
	total: number,
): UploadEvent =>
	job("converting", {
		progress: { phase: "converting", route, done, total, step: "" },
	});

export const ok: UploadSuccess = {
	status: "ok",
	files: ["a.avif"],
	identifiers: ["imga"],
};

export const sending: Working = { phase: "uploading", loaded: 4, total: 10 };
export const sent: Working = { phase: "uploading", loaded: 10, total: 10 };
export const queued: Working = { phase: "queued", ahead: 2 };
export const probing: Working = { phase: "probing" };
export const still: Working = {
	phase: "converting",
	route: "still",
	done: 0,
	total: 1,
};
export const finishing: Working = { phase: "finishing" };
export const waiting: UploadState = { phase: "waiting", ahead: 0 };
export const done: UploadState = { phase: "done", result: ok };
export const canceled: UploadState = { phase: "canceled" };
export const stalled = (from: Working): UploadState => ({
	phase: "stalled",
	from,
});
export const canceling = (from: Working): UploadState => ({
	phase: "canceling",
	from,
});
export const failed = (message: string): UploadState => ({
	phase: "failed",
	message,
});

const response = (
	body: Parameters<typeof transition>[1] & { type: "response" },
) => body;
export const denied = response({
	type: "response",
	response: {
		status: "error",
		message: "Bad file.",
		detail: "x",
		retry: false,
	},
});
export const aborted = response({
	type: "response",
	response: { status: "error", message: "Upload canceled.", canceled: true },
});

export type Row = [string, UploadState, UploadEvent, UploadState];
