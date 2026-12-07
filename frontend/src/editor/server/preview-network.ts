import type { PreviewFetch } from "$lib/embed/preview-fetch";

export const PREVIEW_STUB_HEADER = "x-postkit-preview-stub";

const LOOPBACK = /^http:\/\/127\.0\.0\.1:\d{2,5}$/;

const offline: PreviewFetch = () =>
	Promise.reject(
		new Error("offline: e2e runs fetch previews only from a stub"),
	);

const stubbed =
	(origin: string): PreviewFetch =>
	async (url, init) => {
		const { host, pathname, search } = new URL(url);
		const response = await fetch(`${origin}/${host}${pathname}${search}`, init);
		return new Response(response.body, {
			status: response.status,
			statusText: response.statusText,
			headers: response.headers,
		});
	};

export const previewNetwork = (request: Request): PreviewFetch => {
	if (process.env.POSTKIT_E2E !== "1") return fetch;
	const origin = request.headers.get(PREVIEW_STUB_HEADER) ?? "";
	return LOOPBACK.test(origin) ? stubbed(origin) : offline;
};
