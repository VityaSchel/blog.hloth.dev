import type { UploadState } from "./machine";
import type { UploadSuccess } from "./protocol";

export type Upload = {
	id: string;
	name: string;
	file: File;
	preview: string | null;
	state: UploadState;
};

export type Completion = (result: UploadSuccess, upload: Upload) => void;

export type Entry = {
	upload: Upload;
	slug: string;
	complete: Completion;
	stop: () => void;
	cancel: () => void;
	canceled?: () => void;
	batch: string;
	attempt: number;
	oncancel?: () => void;
	onsettle?: (state: UploadState) => void;
};

const PREVIEWABLE = /^image\/(jpeg|png|webp|gif|avif)$/;

export const previewOf = (file: File) =>
	PREVIEWABLE.test(file.type) && typeof URL.createObjectURL === "function"
		? URL.createObjectURL(file)
		: null;
