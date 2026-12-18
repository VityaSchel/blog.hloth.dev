import {
	endTruncate,
	middleTruncate,
} from "blog.hloth.dev-shared/src/truncate";
import type { ErrorCause } from "../media/error-causes";

export const TOASTER = "postkit";
export const SHORT_MS = 4000;
export const ACTION_MS = 8000;
export const UNTIL_RESOLVED = Number.POSITIVE_INFINITY;
export const TITLE_LIMIT = 48;
export const NAME_LIMIT = 48;
export const DESCRIPTION_LIMIT = 120;
export const SAVE_ID = "save";
export const HEADER_ID = "save:header";

export type ToastKind = "success" | "info" | "warning" | "error" | "loading";

export type ToastAction = { label: string; run: () => void; keep?: boolean };

export type ToastRow = {
	id: string;
	kind: ToastKind;
	title: string;
	description?: string;
	progress?: number;
	actions: ToastAction[];
	duration: number;
};

export type ToastSink = {
	show: (row: ToastRow) => void;
	dismiss: (id: string) => void;
};

export type ErrorDetails = { title: string; log: string };

export type UploadNoun = "image" | "video" | "file";

type Upload = { batch: string; noun?: UploadNoun; show?: () => void };

export type UploadAdded = Upload & { name: string };
export type UploadsAdded = Upload & { count: number };
export type UploadFailed = Upload & {
	cause: ErrorCause;
	retry?: () => void;
	log?: string;
};
export type UploadsProgress = Upload & {
	current: number;
	total: number;
	stage: string;
	fraction: number;
	cancelAll?: () => void;
};

const ABSOLUTE_PATH = /(?:\/[^\s/:'"`]+){2,}\/([^\s/:'"`]+)/g;

export const plainText = (text: string) =>
	text.replace(ABSOLUTE_PATH, "$1").replace(/\s+/g, " ").trim();

export const uploadToastId = (batch: string) => `upload:${batch}`;

const plural = (noun: UploadNoun, count: number) =>
	count === 1 ? noun : `${noun}s`;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const offer = (label: string, run?: () => void, keep?: boolean) =>
	run ? [{ label, run, ...(keep ? { keep } : {}) }] : [];

const timed = (actions: ToastAction[]) =>
	actions.length ? ACTION_MS : SHORT_MS;

const row = (value: ToastRow): ToastRow => ({
	...value,
	title: endTruncate(plainText(value.title), TITLE_LIMIT),
	...(value.description === undefined
		? {}
		: {
				description: endTruncate(
					plainText(value.description),
					DESCRIPTION_LIMIT,
				),
			}),
});

export const createToasts = (
	sink: ToastSink,
	openDetails: (details: ErrorDetails) => void = () => undefined,
) => {
	const details = (title: string, log?: string) =>
		log ? offer("Details", () => openDetails({ title, log }), true) : [];
	const show = (value: ToastRow) => sink.show(row(value));

	return {
		uploadAdded: ({
			batch,
			name,
			noun = "image",
			show: reveal,
		}: UploadAdded) => {
			const actions = offer("Show", reveal);
			show({
				id: uploadToastId(batch),
				kind: "success",
				title: `${capital(noun)} added`,
				description: middleTruncate(name, NAME_LIMIT),
				actions,
				duration: timed(actions),
			});
		},
		uploadsAdded: ({
			batch,
			count,
			noun = "image",
			show: reveal,
		}: UploadsAdded) => {
			const actions = offer("Show", reveal);
			show({
				id: uploadToastId(batch),
				kind: "success",
				title: `Added ${count} ${plural(noun, count)}`,
				actions,
				duration: timed(actions),
			});
		},
		uploadFailed: ({ batch, cause, retry, show: reveal, log }: UploadFailed) =>
			show({
				id: uploadToastId(batch),
				kind: "error",
				title: cause.title,
				description: cause.cause,
				actions: [
					...(cause.retryable ? offer("Retry", retry) : []),
					...offer("Show", reveal),
					...details(cause.title, log),
				],
				duration: UNTIL_RESOLVED,
			}),
		uploadsProgress: (progress: UploadsProgress) => {
			const { batch, current, total, stage, noun = "image" } = progress;
			show({
				id: uploadToastId(batch),
				kind: "loading",
				title: `Uploading ${total} ${plural(noun, total)}`,
				description: `${current} of ${total} · ${stage}`,
				progress: Math.min(1, Math.max(0, progress.fraction)),
				actions: [
					...offer("Show", progress.show, true),
					...offer("Cancel all", progress.cancelAll),
				],
				duration: UNTIL_RESOLVED,
			});
		},
		uploadSettled: (batch: string) => sink.dismiss(uploadToastId(batch)),
		saveRetrying: (log?: string) =>
			show({
				id: SAVE_ID,
				kind: "error",
				title: "Couldn't save, retrying",
				description: "Your edits are kept in this tab.",
				actions: details("Couldn't save, retrying", log),
				duration: UNTIL_RESOLVED,
			}),
		saveOffline: () =>
			show({
				id: SAVE_ID,
				kind: "warning",
				title: "Server offline, retrying",
				description:
					"The dev server isn't answering. Your edits are kept in this tab.",
				actions: [],
				duration: UNTIL_RESOLVED,
			}),
		saveRecovered: () => sink.dismiss(SAVE_ID),
		headerSaveFailed: () =>
			show({
				id: HEADER_ID,
				kind: "error",
				title: "Couldn't save the header",
				description: "Your next header edit tries again.",
				actions: [],
				duration: UNTIL_RESOLVED,
			}),
		headerSaved: () => sink.dismiss(HEADER_ID),
	};
};

export type Toasts = ReturnType<typeof createToasts>;
