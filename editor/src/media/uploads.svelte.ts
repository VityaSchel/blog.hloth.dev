import { SvelteMap } from "svelte/reactivity";
import { canCancel, canRetry, isSettled, transition } from "./machine";
import type { UploadState } from "./machine";
import { jobStore } from "./job-store";
import { cancelJob } from "./transport";
import {
	dismissFailure,
	joinBatch,
	leaveBatch,
	recordInBatch,
} from "./batch-members";
import { takeSlot } from "./slots";
import { transfer } from "./upload-transfer";
import { CANCEL_SLOW_MS, decodedSize } from "./card";
import {
	nameOf,
	previewOf,
	revokePreview,
	type Completion,
	type Entry,
	type Upload,
} from "./upload-entry";

export type { Upload };

const uploads = new SvelteMap<string, Upload>();
const entries = new Map<string, Entry>();
let counter = 0;

const publish = (entry: Entry, upload: Partial<Upload>) => {
	entry.upload = { ...entry.upload, ...upload };
	if (entries.has(entry.upload.id)) uploads.set(entry.upload.id, entry.upload);
};

const update = (entry: Entry, state: UploadState) => {
	publish(entry, { state });
	if (state.phase !== "canceling") clearTimeout(entry.slowTimer);
	const { id, name, file } = entry.upload;
	recordInBatch(entry.batch, { id, name, file, state }, retryUpload);
	if (!isSettled(state)) return;
	entry.onsettle?.(state);
	if (state.phase !== "canceled" || !entry.canceled) return;
	entry.oncancel?.();
	entry.canceled();
};

const step = (entry: Entry, event: Parameters<typeof transition>[1]) =>
	update(entry, transition(entry.upload.state, event));

const measure = (entry: Entry) => {
	const { file } = entry.upload;
	void decodedSize(file).then(
		(size) => entry.upload.file === file && publish(entry, { size }),
	);
};

const begin = (entry: Entry) => {
	entry.canceled = undefined;
	publish(entry, { since: Date.now() });
	step(entry, { type: "wait", ahead: 0 });
	let started = false;
	const leave = takeSlot(
		(done, report) => {
			started = true;
			transfer(entry, step, done, report);
		},
		(ahead) =>
			entry.upload.state.phase === "waiting" &&
			step(entry, { type: "wait", ahead }),
	);
	if (!started) entry.stop = leave;
};

const enroll = (entry: Entry, batch: string) => {
	if (entry.batch !== batch) {
		dismissFailure(entry.batch, entry.upload.id);
		leaveBatch(entry.batch, entry.upload.id, retryUpload);
	}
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
		name: nameOf(file),
		file,
		preview: previewOf(file),
		size: null,
		since: Date.now(),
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
	measure(entry);
	begin(entry);
	return upload;
};

export const cancelUpload = (id: string, then: () => void = () => {}) => {
	const entry = entries.get(id);
	if (!entry || !canCancel(entry.upload.state)) return;
	entry.canceled = then;
	step(entry, { type: "cancel" });
	if (entry.upload.state.phase !== "canceling") return entry.stop();
	entry.cancel();
	entry.slowTimer = setTimeout(
		() => step(entry, { type: "slow" }),
		CANCEL_SLOW_MS,
	);
};

export const retryUpload = (id: string) => {
	const entry = entries.get(id);
	if (!entry || !canRetry(entry.upload.state)) return;
	if (!isSettled(entry.upload.state)) {
		entry.attempt += 1;
		entry.stop();
	}
	enroll(entry, newBatch());
	begin(entry);
};

export const chooseAnotherFile = (id: string, file: File) => {
	const entry = entries.get(id);
	if (!entry || entry.upload.state.phase !== "failed") return;
	revokePreview(entry.upload);
	publish(entry, {
		file,
		name: nameOf(file),
		preview: previewOf(file),
		size: null,
	});
	measure(entry);
	enroll(entry, newBatch());
	begin(entry);
};

export const forgetUpload = (id: string) => {
	const entry = entries.get(id);
	if (!entry) return;
	cancelUpload(id);
	dismissFailure(entry.batch, id);
	if (!isSettled(entry.upload.state)) entry.stop();
	clearTimeout(entry.slowTimer);
	revokePreview(entry.upload);
	entries.delete(id);
	uploads.delete(id);
};

export const uploadOf = (id: string) => uploads.get(id);

export const cancelOrphanJobs = () => jobStore.cancelOrphans(cancelJob);
