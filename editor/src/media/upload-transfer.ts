import { isSettled, type UploadEvent } from "./machine";
import { cancelJob, sendFile, watchJob } from "./transport";
import { stallWatch, systemClock, type Clock } from "./stall";
import { jobId, jobStore } from "./job-store";
import type { JobStatus, UploadResponse } from "./protocol";
import type { Entry } from "./upload-entry";

type Step = (entry: Entry, event: UploadEvent) => void;

const ENDED = new Set<JobStatus["phase"]>(["done", "failed", "canceled"]);

const waitsForServer = (response: UploadResponse, entry: Entry) =>
	response.status === "error" &&
	response.lost === true &&
	entry.upload.state.phase !== "canceling";

export const transfer = (
	entry: Entry,
	step: Step,
	done: () => void,
	report: (ahead: number) => void,
	clock: Clock = systemClock,
) => {
	const { upload, slug } = entry;
	const attempt = ++entry.attempt;
	const current = () => entry.attempt === attempt;
	const job = jobId(upload.id, attempt);
	jobStore.remember(job);
	const watching = new AbortController();
	let lost = false;
	const end = (event: UploadEvent) => {
		if (!current() || isSettled(entry.upload.state)) return;
		step(entry, event);
		entry.stop();
	};
	const stall = stallWatch(
		{
			onStall: () => current() && step(entry, { type: "stall" }),
			onDead: () => end({ type: "dead" }),
		},
		clock,
	);
	const quiet = () => {
		stall.stop();
		watching.abort();
		jobStore.forget(job);
		done();
	};
	step(entry, { type: "start", size: upload.file.size });
	stall.alive();
	const sending = sendFile(slug, upload.file, job, (loaded, total) => {
		if (!current()) return;
		stall.alive();
		step(entry, { type: "bytes", loaded, total });
	});
	void watchJob(
		job,
		(status) => {
			if (!current()) return;
			if (lost && ENDED.has(status.phase)) return end({ type: "network" });
			stall.alive();
			report(status.ahead);
			step(entry, { type: "job", status });
			const { phase } = entry.upload.state;
			if (phase === "canceling") void cancelJob(job);
			if (phase === "canceled") entry.stop();
		},
		watching.signal,
		() => lost && end({ type: "dead" }),
	);
	entry.stop = () => {
		quiet();
		sending.abort();
		void cancelJob(job);
	};
	entry.cancel = () => void cancelJob(job);
	void sending.response.then((response) => {
		if (current() && waitsForServer(response, entry)) {
			lost = true;
			return;
		}
		quiet();
		if (!current() || isSettled(entry.upload.state)) return;
		if (response.status === "ok" && entry.upload.state.phase !== "canceling") {
			entry.upload = {
				...entry.upload,
				state: { phase: "done", result: response },
			};
			entry.complete(response, entry.upload);
		}
		step(entry, { type: "response", response });
	});
};
