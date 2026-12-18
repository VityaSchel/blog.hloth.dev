import { MEDIA_ENDPOINT, type UploadResponse } from "../media/protocol";
import type { FakeMedia } from "./fake-media";

type Handler = ((event: ProgressEvent) => void) | null;

export const urlOf = (input: string | URL) => {
	const href = globalThis.location?.href ?? "";
	return new URL(
		String(input),
		/^https?:/.test(href) ? href : "http://gallery.invalid/",
	);
};

const progress = (loaded: number, total: number) =>
	new ProgressEvent("progress", { loaded, total, lengthComputable: true });

const statusOf = (response: UploadResponse) => {
	if (response.status === "ok") return 200;
	return response.canceled ? 499 : (response.http ?? 422);
};

export const galleryXhr = (Real: typeof XMLHttpRequest, media: FakeMedia) =>
	class GalleryXhr extends Real {
		#fake = false;
		#text = "";
		#status = 0;
		#upload: { onprogress: Handler } = { onprogress: null };

		open(method: string, url: string | URL, ...rest: unknown[]) {
			const target = urlOf(url);
			this.#fake =
				method.toUpperCase() === "POST" && target.pathname === MEDIA_ENDPOINT;
			if (this.#fake) return;
			(super.open as (...args: unknown[]) => void)(method, url, ...rest);
			const real = Object.getOwnPropertyDescriptor(Real.prototype, "upload");
			const upload = (real?.get?.call(this) ??
				null) as XMLHttpRequestUpload | null;
			if (upload)
				upload.onprogress = (event) => this.#upload.onprogress?.(event);
		}

		constructor() {
			super();
			Object.defineProperty(this, "upload", { get: () => this.#upload });
		}

		get responseText() {
			return this.#fake ? this.#text : super.responseText;
		}

		get status() {
			return this.#fake ? this.#status : super.status;
		}

		send(body?: Document | XMLHttpRequestBodyInit | null) {
			if (!this.#fake) return super.send(body);
			const form = body instanceof FormData ? body : new FormData();
			const file = form.get("file");
			const size = file instanceof File ? file.size : 0;
			media.post(
				String(form.get("job") ?? ""),
				file instanceof File ? file : undefined,
				(response: UploadResponse) => {
					this.#upload.onprogress?.(progress(size, size));
					this.#text = JSON.stringify(response);
					this.#status = statusOf(response);
					this.onload?.call(this, new ProgressEvent("load"));
				},
				(loaded, total) => this.#upload.onprogress?.(progress(loaded, total)),
			);
		}

		abort() {
			if (!this.#fake) return super.abort();
			this.onabort?.call(this, new ProgressEvent("abort"));
		}
	};
