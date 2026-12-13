import { SvelteMap } from "svelte/reactivity";
import { canCancel, isSettled, transition, type UploadEvent } from "./machine";
import type { UploadState } from "./machine";
import { cancelJob, watchJob } from "./transport";
import { sendFrame, type FrameRequest } from "./frame-client";
import type { UploadSuccess } from "./protocol";

export type FrameJob = {
	key: string;
	name: string;
	preview: string | null;
	since: number;
	state: UploadState;
};

type Entry = {
	job: FrameJob;
	request: FrameRequest;
	done: (result: UploadSuccess) => void;
	attempt: number;
	stop: () => void;
};

const jobs = new SvelteMap<string, FrameJob>();
const entries = new Map<string, Entry>();
let counter = 0;

const publish = (entry: Entry, change: Partial<FrameJob>) => {
	entry.job = { ...entry.job, ...change };
	if (entries.get(entry.job.key) === entry) jobs.set(entry.job.key, entry.job);
};

const stepOf = (entry: Entry, attempt: number) => (event: UploadEvent) => {
	if (entry.attempt !== attempt || isSettled(entry.job.state)) return;
	publish(entry, { state: transition(entry.job.state, event) });
};

const begin = (entry: Entry) => {
	const attempt = ++entry.attempt;
	const job = `frame-${++counter}-${attempt}`;
	const sending = new AbortController();
	const watching = new AbortController();
	const step = stepOf(entry, attempt);
	entry.stop = () => {
		sending.abort();
		watching.abort();
		void cancelJob(job);
	};
	publish(entry, { since: Date.now(), state: { phase: "probing" } });
	void watchJob(
		job,
		(status) => step({ type: "job", status }),
		watching.signal,
	);
	void sendFrame(entry.request, job, sending.signal).then((response) => {
		watching.abort();
		if (entry.attempt !== attempt || isSettled(entry.job.state)) return;
		step({ type: "response", response });
		if (response.status === "ok") entry.done(response);
	});
};

export const startFramePoster = (
	key: string,
	request: FrameRequest,
	label: { name: string; preview: string | null },
	done: (result: UploadSuccess) => void,
) => {
	entries.get(key)?.stop();
	const entry: Entry = {
		job: { key, ...label, since: Date.now(), state: { phase: "probing" } },
		request,
		done,
		attempt: 0,
		stop: () => {},
	};
	entries.set(key, entry);
	begin(entry);
};

export const framePosterOf = (key: string) => jobs.get(key);

export const cancelFramePoster = (key: string) => {
	const entry = entries.get(key);
	if (!entry || !canCancel(entry.job.state)) return;
	entry.stop();
	publish(entry, { state: { phase: "canceled" } });
};

export const retryFramePoster = (key: string) => {
	const entry = entries.get(key);
	if (entry && isSettled(entry.job.state)) begin(entry);
};

export const forgetFramePoster = (key: string) => {
	entries.get(key)?.stop();
	entries.delete(key);
	jobs.delete(key);
};
