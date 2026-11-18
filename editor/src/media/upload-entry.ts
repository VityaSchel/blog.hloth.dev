import type { UploadState } from "./machine";
import type { UploadSuccess } from "./protocol";
import type { PreviewSize } from "./card";

export type Upload = {
	id: string;
	name: string;
	file: File;
	preview: string | null;
	size: PreviewSize | null;
	since: number;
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
	slowTimer?: ReturnType<typeof setTimeout>;
	oncancel?: () => void;
	onsettle?: (state: UploadState) => void;
};

const PREVIEWABLE = /^image\/(jpeg|png|webp|gif|avif)$/;

export const previewOf = (file: File) =>
	PREVIEWABLE.test(file.type) && typeof URL.createObjectURL === "function"
		? URL.createObjectURL(file)
		: null;

export const nameOf = (file: File) => file.name || "Pasted image";

export const revokePreview = (upload: Upload) => {
	if (upload.preview) URL.revokeObjectURL(upload.preview);
};
