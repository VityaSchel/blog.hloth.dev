import { errorCause } from "./error-causes";
import type { UploadState } from "./machine";

export type AssetStage = {
	label: string;
	percent: number | null;
	elapsedMs?: number;
};

export type AssetFailure = {
	title: string;
	cause: string;
	retryable: boolean;
	log?: string;
};

export type AssetDrag = "valid" | "invalid" | null;

export type AssetCompanion = {
	label: string;
	name: string;
	meta: string;
	note: string;
	onchoose?: () => void;
};

export const ELAPSED_AFTER_MS = 3000;

export const elapsedText = (stage: AssetStage | null) =>
	stage?.elapsedMs && stage.elapsedMs >= ELAPSED_AFTER_MS
		? ` · ${Math.floor(stage.elapsedMs / 1000)} s`
		: "";

export const dropHint = (
	dragover: AssetDrag,
	empty: boolean,
	accept: "image" | "video",
) => {
	if (dragover === "valid") return "Drop to replace";
	if (dragover === "invalid")
		return accept === "video" ? "Videos only" : "Images only";
	return empty ? "or drop a file here" : "Drop a file here to replace it.";
};

const accepts = (type: string, accept: "image" | "video") =>
	!type || type.startsWith(accept === "video" ? "video/" : "image/");

export const dragKindOf = (
	event: DragEvent,
	accept: "image" | "video",
): AssetDrag => {
	const items = Array.from(event.dataTransfer?.items ?? []);
	const files = items.filter((item) => item.kind === "file");
	if (!files.length) return null;
	return files.every((item) => accepts(item.type, accept))
		? "valid"
		: "invalid";
};

export const failureOf = (
	state: UploadState | undefined,
	name: string,
): AssetFailure | null =>
	state?.phase === "failed"
		? {
				...errorCause(state, name),
				log: [state.message, state.detail].filter(Boolean).join("\n\n"),
			}
		: null;
