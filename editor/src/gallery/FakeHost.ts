import type { DocumentResult, SaveResult } from "../api";
import { MEDIA_ENDPOINT } from "../media/protocol";
import { ORIGINAL_ENDPOINT, type OriginalInfo } from "../media/original-client";
import { createFakeMedia, windowClock, type Clock } from "./fake-media";
import { galleryXhr, urlOf } from "./fake-xhr";

type Options = { clock?: Clock; document?: DocumentResult };
type Listener = ((event: MessageEvent) => void) | null;

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" },
	});

const pathOf = (input: RequestInfo | URL) =>
	urlOf(input instanceof Request ? input.url : input);

const STORED: OriginalInfo = {
	stored: {
		name: "upload.jpg",
		format: "JPEG",
		bytes: 3_565_158,
		width: 4032,
		height: 3024,
		downloads: false,
	},
	shipped: null,
};

const EMPTY: DocumentResult = {
	doc: { type: "doc", content: [{ type: "paragraph" }] },
	frontmatter: null,
	version: 0,
	hash: "",
};

export const createFakeHost = ({
	clock = windowClock,
	document = EMPTY,
}: Options = {}) => {
	const media = createFakeMedia(clock);
	const sources = new Set<{ onmessage: Listener }>();
	const payloads: unknown[] = [];
	const frontmatter: string[] = [];
	const plan = { failures: 0, delayMs: 0, offline: false, conflict: false };
	let version = document.version;

	const wait = (ms: number) =>
		new Promise<void>((resolve) =>
			ms > 0 ? clock.setTimeout(resolve, ms) : resolve(),
		);

	const answerSave = async (body: string): Promise<Response> => {
		payloads.push(JSON.parse(body));
		await wait(plan.delayMs);
		if (plan.offline) throw new TypeError("Failed to fetch");
		if (plan.failures > 0) {
			plan.failures -= 1;
			return new Response("Internal Server Error", { status: 500 });
		}
		if (plan.conflict) {
			plan.conflict = false;
			return json({ status: "conflict", version } satisfies SaveResult);
		}
		version += 1;
		return json({ status: "saved", version } satisfies SaveResult);
	};

	const answerMedia = async (url: URL, method: string) => {
		const id = url.searchParams.get("job") ?? "";
		if (method === "DELETE") {
			media.remove(id);
			return new Response(null, { status: 204 });
		}
		return json(await media.poll(id, Number(url.searchParams.get("after"))));
	};

	const route = async (url: URL, init: RequestInit = {}) => {
		const method = (init.method ?? "GET").toUpperCase();
		const body = typeof init.body === "string" ? init.body : "";
		switch (url.pathname) {
			case "/_editor/save":
				return answerSave(body);
			case "/_editor/frontmatter":
				frontmatter.push(body);
				return json({ status: "saved" });
			case "/_editor/document":
				return json({ ...document, version });
			case MEDIA_ENDPOINT:
				return answerMedia(url, method);
			case ORIGINAL_ENDPOINT:
				return json(STORED);
		}
		return null;
	};

	const originals = {
		fetch: globalThis.fetch,
		beacon: globalThis.navigator?.sendBeacon,
		XMLHttpRequest: globalThis.XMLHttpRequest,
		EventSource: globalThis.EventSource,
	};

	const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit) =>
		(await route(pathOf(input), init)) ??
		originals.fetch.call(globalThis, input, init);

	const beacon = (target: string | URL, data?: BodyInit | null) => {
		if (pathOf(target).pathname !== "/_editor/save")
			return originals.beacon?.call(navigator, target, data) ?? false;
		if (data instanceof Blob) void data.text().then(answerSave);
		return true;
	};

	class GalleryEventSource {
		onmessage: Listener = null;
		onerror: Listener = null;
		readonly url: string;
		constructor(url: string | URL) {
			this.url = String(url);
			sources.add(this);
		}
		close() {
			sources.delete(this);
		}
	}

	const createSource = (url: string | URL, init?: EventSourceInit) =>
		pathOf(url).pathname === "/_editor/watch"
			? new GalleryEventSource(url)
			: new originals.EventSource(url, init);

	const install = () => {
		globalThis.fetch = fakeFetch as typeof fetch;
		if (globalThis.navigator)
			navigator.sendBeacon = beacon as typeof navigator.sendBeacon;
		if (originals.XMLHttpRequest)
			globalThis.XMLHttpRequest = galleryXhr(originals.XMLHttpRequest, media);
		globalThis.EventSource = function (url: string | URL, init?: object) {
			return createSource(url, init);
		} as unknown as typeof EventSource;
	};

	const uninstall = () => {
		globalThis.fetch = originals.fetch;
		if (originals.beacon) navigator.sendBeacon = originals.beacon;
		if (originals.XMLHttpRequest)
			globalThis.XMLHttpRequest = originals.XMLHttpRequest;
		globalThis.EventSource = originals.EventSource;
	};

	return {
		media,
		install,
		uninstall,
		fetch: fakeFetch,
		save: {
			fail: (count = 1) => void (plan.failures = count),
			delay: (ms: number) => void (plan.delayMs = ms),
			offline: (value = true) => void (plan.offline = value),
			conflict: () => void (plan.conflict = true),
			payloads: () => [...payloads],
			frontmatter: () => [...frontmatter],
			version: () => version,
		},
		watch: {
			diverge: (origin: "peer" | "external" = "external") => {
				const event = new MessageEvent("message", {
					data: JSON.stringify({ origin }),
				});
				for (const source of sources) source.onmessage?.(event);
			},
			sources: () => sources.size,
		},
	};
};

export type FakeHost = ReturnType<typeof createFakeHost>;
