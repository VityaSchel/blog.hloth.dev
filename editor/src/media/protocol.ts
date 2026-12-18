export const MEDIA_ENDPOINT = "/_editor/media";

export type ConversionRoute = "still" | "hdr" | "video" | "poster";

export type ConversionProgress =
	| { phase: "probing" }
	| {
			phase: "converting";
			route: ConversionRoute;
			done: number;
			total: number;
			step: string;
	  }
	| { phase: "finishing" };

export type JobPhase =
	"queued" | ConversionProgress["phase"] | "done" | "failed" | "canceled";

export type JobStatus = {
	id: string;
	revision: number;
	phase: JobPhase;
	ahead: number;
	progress: ConversionProgress | null;
};

export type UploadSuccess = {
	status: "ok";
	files: string[];
	identifiers: string[];
	hdr?: { headroom: number };
};

export type UploadFailure = {
	status: "error";
	message: string;
	detail?: string;
	canceled?: boolean;
	retry?: boolean;
	http?: number;
	lost?: boolean;
};

export type UploadResponse = UploadSuccess | UploadFailure;

export const JOB_POLL_MS = 10_000;

export const DEAD_MESSAGE = "The dev server stopped responding.";

export const NETWORK_MESSAGE =
	"Couldn't reach the editor server. Check that astro dev is still running, then retry.";
