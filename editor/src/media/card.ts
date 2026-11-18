import type { ConversionRoute } from "./protocol";
import type { UploadState } from "./machine";
import { STALL_MS } from "./stall";

export const STALLED_LABEL = `No word from the dev server for ${STALL_MS / 1000} s`;

export const CANCELING_LABEL = "Canceling…";

const MB = 1024 * 1024;

const sizeRange = (loaded: number, total: number) =>
	total < MB
		? `${Math.round(loaded / 1024)} of ${Math.max(1, Math.round(total / 1024))} KB`
		: `${(loaded / MB).toFixed(1)} of ${(total / MB).toFixed(1)} MB`;

const CONVERTING: Record<
	ConversionRoute,
	(done: number, total: number) => string
> = {
	still: () => "Converting to AVIF",
	hdr: (done, total) => `HDR · ${done} of ${total} sizes`,
	video: (done, total) => `Encoding video · ${done} of ${total}`,
};

type Phase = UploadState["phase"];
type StateOf<P extends Phase> = Extract<UploadState, { phase: P }>;

const STAGES: { [P in Phase]: (state: StateOf<P>) => string } = {
	waiting: ({ ahead }) =>
		ahead > 0 ? `Waiting · ${ahead} ahead` : "Waiting to upload",
	uploading: ({ loaded, total }) =>
		total > 0 && loaded >= total
			? "Uploaded · starting conversion"
			: `Uploading · ${sizeRange(loaded, total)}`,
	queued: ({ ahead }) =>
		ahead > 0 ? `Waiting · ${ahead} ahead` : "Waiting to convert",
	probing: () => "Reading the file",
	converting: ({ route, done, total }) => CONVERTING[route](done, total),
	finishing: () => "Saving",
	stalled: () => STALLED_LABEL,
	canceling: () => CANCELING_LABEL,
	done: () => "Added",
	failed: ({ message }) => message,
	canceled: () => "Canceled",
};

export const statusText = (state: UploadState) =>
	(STAGES[state.phase] as (state: UploadState) => string)(state);

const UPLOAD_SHARE = 15;
const FINISH_AT = 96;

export const percentOf = (state: UploadState): number | null => {
	switch (state.phase) {
		case "waiting":
			return 0;
		case "uploading":
			return state.total
				? Math.round((state.loaded / state.total) * UPLOAD_SHARE)
				: 0;
		case "queued":
			return UPLOAD_SHARE;
		case "converting":
			return state.total
				? Math.round(
						UPLOAD_SHARE +
							(state.done / state.total) * (FINISH_AT - UPLOAD_SHARE),
					)
				: null;
		case "finishing":
			return FINISH_AT;
		case "stalled":
		case "canceling":
			return percentOf(state.from);
		case "done":
			return 100;
		default:
			return null;
	}
};
