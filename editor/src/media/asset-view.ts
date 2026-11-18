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
