import type { ConversionRoute } from "./protocol";
import type { UploadState } from "./machine";
import { STALL_MS } from "./stall";
import { ELAPSED_AFTER_MS } from "./asset-view";
import type { AlbumBlock, MediaKind } from "./batch-outcome";

export const STALLED_LABEL = `No word from the dev server for ${STALL_MS / 1000} s`;

export const CANCELING_LABEL = "Canceling…";

export const CANCEL_SLOW_MS = 10_000;

export const CANCEL_SLOW_TITLE = "The converter may still be running";

export const NOT_SAVED_NOTE = "This card isn't saved, so a reload removes it.";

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
	poster: (done) => (done ? "Encoding the poster" : "Matching the frame"),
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

const TIMED = new Set<Phase>([
	"uploading",
	"queued",
	"probing",
	"converting",
	"finishing",
]);

export const elapsedSuffix = (state: UploadState, elapsedMs: number) =>
	TIMED.has(state.phase) && elapsedMs >= ELAPSED_AFTER_MS
		? ` · ${Math.floor(elapsedMs / 1000)} s`
		: "";

export const stageLine = (state: UploadState, elapsedMs = 0) =>
	`${statusText(state)}${elapsedSuffix(state, elapsedMs)}`;

const BYTES_SHARE = 20;
const PROBING_AT = 22;
const CONVERT_FROM = 25;
const CONVERT_SHARE = 70;
const FINISH_AT = 97;

const converted = (done: number, total: number) =>
	Math.round(CONVERT_FROM + (done / total) * CONVERT_SHARE);

export const percentOf = (state: UploadState): number | null => {
	switch (state.phase) {
		case "waiting":
			return 0;
		case "uploading":
			return state.total
				? Math.round((state.loaded / state.total) * BYTES_SHARE)
				: 0;
		case "queued":
			return BYTES_SHARE;
		case "probing":
			return PROBING_AT;
		case "converting":
			return state.total ? converted(state.done, state.total) : null;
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

export type Segment = { from: number; to: number };

export const segmentOf = (state: UploadState): Segment | null => {
	switch (state.phase) {
		case "probing":
			return { from: PROBING_AT, to: CONVERT_FROM };
		case "converting":
			return state.total && state.done < state.total
				? {
						from: converted(state.done, state.total),
						to: converted(state.done + 1, state.total),
					}
				: null;
		case "finishing":
			return { from: FINISH_AT, to: 100 };
		default:
			return null;
	}
};

export type PreviewSize = { width: number; height: number };

export type SizedBox = { width: number; ratio: number };

const IMAGE_WIDTH = 680;
const PORTRAIT_HEIGHT = 500;
const SIZED_MIN_WIDTH = 240;
const SIZED_MIN_HEIGHT = 160;
export const TILE_RATIO = 1.6;

export const sizedBox = (
	size: PreviewSize | null | undefined,
): SizedBox | null => {
	if (!size || size.width <= 0 || size.height <= 0) return null;
	const ratio = size.width / size.height;
	const width = Math.min(
		size.width,
		IMAGE_WIDTH,
		ratio <= 1 ? Math.round(ratio * PORTRAIT_HEIGHT) : IMAGE_WIDTH,
	);
	if (width < SIZED_MIN_WIDTH || width / ratio < SIZED_MIN_HEIGHT) return null;
	return { width, ratio };
};

export const decodedSize = async (file: Blob): Promise<PreviewSize | null> => {
	if (typeof createImageBitmap !== "function") return null;
	try {
		const bitmap = await createImageBitmap(file);
		const size = { width: bitmap.width, height: bitmap.height };
		bitmap.close();
		return size;
	} catch {
		return null;
	}
};

export const batchLabelText = (
	landing: MediaKind[],
	album: AlbumBlock = "carousel",
) => {
	if (landing.length > 1)
		return `${landing.length} files · they'll form a ${album}`;
	if (!landing.length) return null;
	if (album === "gallery") return "1 file · will be added as a gallery";
	return `1 file · will be added as ${landing[0] === "video" ? "a video" : "an image"}`;
};
