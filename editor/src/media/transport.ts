import {
	MEDIA_ENDPOINT,
	NETWORK_MESSAGE,
	type JobStatus,
	type UploadResponse,
} from "./protocol";

export type Transfer = {
	response: Promise<UploadResponse>;
	abort: () => void;
};

const parse = (text: string): UploadResponse => {
	try {
		const body = JSON.parse(text) as UploadResponse | { status: "no-file" };
		if (body.status === "ok" || body.status === "error") return body;
	} catch {
		return { status: "error", message: NETWORK_MESSAGE, detail: text };
	}
	return { status: "error", message: "The server didn't receive a file." };
};

const SERVER_ERROR = 500;

const answer = (text: string, status: number): UploadResponse => {
	const response = parse(text);
	return response.status === "error" && status >= SERVER_ERROR
		? { ...response, http: status }
		: response;
};

export const sendFile = (
	slug: string,
	file: File,
	job: string,
	onBytes: (loaded: number, total: number) => void,
): Transfer => {
	const request = new XMLHttpRequest();
	const form = new FormData();
	form.set("slug", slug);
	form.set("job", job);
	form.set("file", file);
	const response = new Promise<UploadResponse>((resolve) => {
		request.upload.onprogress = (event) =>
			onBytes(event.loaded, event.lengthComputable ? event.total : file.size);
		request.onload = () =>
			resolve(answer(request.responseText, request.status));
		request.onerror = () =>
			resolve({ status: "error", message: NETWORK_MESSAGE, lost: true });
		request.onabort = () =>
			resolve({ status: "error", message: "Upload canceled.", canceled: true });
	});
	request.open("POST", MEDIA_ENDPOINT);
	request.send(form);
	return { response, abort: () => request.abort() };
};

const RETRY_MS = 400;
const GONE = 404;

export const watchJob = async (
	job: string,
	onStatus: (status: JobStatus) => void,
	signal: AbortSignal,
	onGone: () => void = () => {},
) => {
	let after = -1;
	while (!signal.aborted) {
		try {
			const response = await fetch(
				`${MEDIA_ENDPOINT}?job=${encodeURIComponent(job)}&after=${after}`,
				{ signal },
			);
			if (!response.ok) {
				if (response.status === GONE) onGone();
				await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
				continue;
			}
			const status = (await response.json()) as JobStatus;
			if (signal.aborted) return;
			after = status.revision;
			onStatus(status);
		} catch {
			if (signal.aborted) return;
			await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
		}
	}
};

export const cancelJob = (job: string) =>
	fetch(`${MEDIA_ENDPOINT}?job=${encodeURIComponent(job)}`, {
		method: "DELETE",
		keepalive: true,
	}).catch(() => undefined);
