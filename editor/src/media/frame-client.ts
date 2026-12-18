import { NETWORK_MESSAGE, type UploadResponse } from "./protocol";

export const FRAME_ENDPOINT = "/_editor/poster";

export type FrameList =
	| { status: "ok"; times: number[]; current: number | null; stored: boolean }
	| { status: "error"; message: string };

export type FrameRequest = {
	slug: string;
	src: string;
	poster: string | null;
	index: number;
};

export type FramePick = { index: number; time: number };

const query = ({ slug, src, poster }: Omit<FrameRequest, "index">) => {
	const params = new URLSearchParams({ slug, src });
	if (poster) params.set("poster", poster);
	return params;
};

export const fetchFrames = async (
	request: Omit<FrameRequest, "index">,
	signal?: AbortSignal,
): Promise<FrameList> => {
	try {
		const response = await fetch(`${FRAME_ENDPOINT}?${query(request)}`, {
			signal,
		});
		return (await response.json()) as FrameList;
	} catch {
		return { status: "error", message: NETWORK_MESSAGE };
	}
};

export const sendFrame = async (
	request: FrameRequest,
	job: string,
	signal: AbortSignal,
): Promise<UploadResponse> => {
	const form = new FormData();
	for (const [key, value] of query(request)) form.set(key, value);
	form.set("frame", String(request.index));
	form.set("job", job);
	try {
		const response = await fetch(FRAME_ENDPOINT, {
			method: "POST",
			body: form,
			signal,
		});
		const body = (await response.json()) as UploadResponse;
		return body.status === "error" && response.status >= 500
			? { ...body, http: response.status }
			: body;
	} catch {
		return signal.aborted
			? { status: "error", message: "Canceled.", canceled: true }
			: { status: "error", message: NETWORK_MESSAGE, lost: true };
	}
};

export const clockOf = (seconds: number) => {
	const milliseconds = Math.round(Math.max(0, seconds) * 1000);
	const minutes = Math.floor(milliseconds / 60_000);
	const rest = ((milliseconds % 60_000) / 1000).toFixed(3).padStart(6, "0");
	return `${minutes}:${rest}`;
};
