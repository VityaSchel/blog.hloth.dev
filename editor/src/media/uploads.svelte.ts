import { SvelteMap } from "svelte/reactivity";
import { canCancel, canRetry, isSettled, transition } from "./machine";
import type { UploadState } from "./machine";
import { cancelJob, sendFile, watchJob } from "./transport";
import { joinBatch, leaveBatch, recordInBatch } from "./batch-members";
import { takeSlot } from "./slots";
import { stallWatch } from "./stall";
import { jobId, jobStore } from "./job-store";
import {
	previewOf,
	type Completion,
	type Entry,
	type Upload,
} from "./upload-entry";

export type { Upload };

const uploads = new SvelteMap<string, Upload>();
const entries = new Map<string, Entry>();
let counter = 0;

const update = (entry: Entry, state: UploadState) => {
	entry.upload = { ...entry.upload, state };
	if (entries.has(entry.upload.id)) uploads.set(entry.upload.id, entry.upload);
	if (!isSettled(state)) return;
	const { id, name, file } = entry.upload;
	recordInBatch(entry.batch, { id, name, file, state }, retryUpload);
	entry.onsettle?.(state);
	if (state.phase !== "canceled" || !entry.canceled) return;
	entry.oncancel?.();
	entry.canceled();
};

const step = (entry: Entry, event: Parameters<typeof transition>[1]) =>
	update(entry, transition(entry.upload.state, event));

const transfer = (
	entry: Entry,
	done: () => void,
	report: (ahead: number) => void,
) => {
	const { upload, slug } = entry;
	const attempt = ++entry.attempt;
	const current = () => entry.attempt === attempt;
	const job = jobId(upload.id, attempt);
	jobStore.remember(job);
	const watching = new AbortController();
	const stall = stallWatch({
		onStall: () => current() && step(entry, { type: "stall" }),
		onDead: () => {
			if (!current()) return;
			step(entry, { type: "dead" });
			entry.stop();
		},
	});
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
			stall.alive();
			report(status.ahead);
			step(entry, { type: "job", status });
			const { phase } = entry.upload.state;
			if (phase === "canceling") void cancelJob(job);
			if (phase === "canceled") entry.stop();
		},
		watching.signal,
	);
	entry.stop = () => {
		quiet();
		sending.abort();
		void cancelJob(job);
	};
	entry.cancel = () => void cancelJob(job);
	void sending.response.then((response) => {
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

const begin = (entry: Entry) => {
	entry.canceled = undefined;
	step(entry, { type: "wait", ahead: 0 });
	let started = false;
	const leave = takeSlot(
		(done, report) => {
			started = true;
			transfer(entry, done, report);
		},
		(ahead) =>
			entry.upload.state.phase === "waiting" &&
			step(entry, { type: "wait", ahead }),
	);
	if (!started) entry.stop = leave;
};

const enroll = (entry: Entry, batch: string) => {
	entry.batch = batch;
	joinBatch(batch, entry.upload.id);
};

export const newBatch = () => `batch-${++counter}`;

export const startUpload = (
	slug: string,
	file: File,
	complete: Completion,
	batch = newBatch(),
	oncancel?: () => void,
	onsettle?: (state: UploadState) => void,
): Upload => {
	const id = `upload-${++counter}`;
	const upload: Upload = {
		id,
		name: file.name || "Pasted image",
		file,
		preview: previewOf(file),
		state: { phase: "uploading", loaded: 0, total: file.size },
	};
	const entry: Entry = {
		upload,
		slug,
		complete,
		stop: () => {},
		cancel: () => {},
		batch,
		attempt: 0,
		oncancel,
		onsettle,
	};
	entries.set(id, entry);
	uploads.set(id, upload);
	enroll(entry, batch);
	begin(entry);
	return upload;
};

export const cancelUpload = (id: string, then: () => void = () => {}) => {
	const entry = entries.get(id);
	if (!entry || !canCancel(entry.upload.state)) return;
	entry.canceled = then;
	step(entry, { type: "cancel" });
	if (entry.upload.state.phase === "canceling") entry.cancel();
	else entry.stop();
};

export const retryUpload = (id: string) => {
	const entry = entries.get(id);
	if (!entry || !canRetry(entry.upload.state)) return;
	if (!isSettled(entry.upload.state)) {
		entry.attempt += 1;
		entry.stop();
		leaveBatch(entry.batch, id, retryUpload);
	}
	enroll(entry, newBatch());
	begin(entry);
};

export const forgetUpload = (id: string) => {
	const entry = entries.get(id);
	if (!entry) return;
	cancelUpload(id);
	if (entry.upload.preview) URL.revokeObjectURL(entry.upload.preview);
	entries.delete(id);
	uploads.delete(id);
};

export const uploadOf = (id: string) => uploads.get(id);

export const cancelOrphanJobs = () => jobStore.cancelOrphans(cancelJob);
