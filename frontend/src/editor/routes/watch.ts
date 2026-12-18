import type { APIRoute } from "astro";
import { watch } from "node:fs";
import path from "node:path";
import {
	readDocument,
	resolveDocument,
	revisionOf,
	writerOf,
} from "blog.hloth.dev-editor/src/host/documents";
import { invalidateSession } from "blog.hloth.dev-editor/src/host/session";
import type { WatchMessage } from "blog.hloth.dev-editor/src/api";

export const prerender = false;

const SETTLE_MS = 120;
const POLL_MS = 1_000;

export const GET: APIRoute = async ({ url, request }) => {
	const slug = url.searchParams.get("slug");
	const client = url.searchParams.get("client") ?? "";
	if (!slug) return new Response("slug required", { status: 400 });
	const file = resolveDocument(slug);
	let lastRevision = revisionOf(await readDocument(slug));

	let cancel = () => {};
	const stream = new ReadableStream({
		cancel() {
			cancel();
		},
		start(controller) {
			const encoder = new TextEncoder();
			let timer: ReturnType<typeof setTimeout> | undefined;
			let closed = false;

			const check = async () => {
				let revision: string;
				try {
					revision = revisionOf(await readDocument(slug));
				} catch {
					return;
				}
				if (closed || revision === lastRevision) return;
				lastRevision = revision;
				const writer = writerOf(slug, revision);
				const origin: WatchMessage["origin"] =
					writer === undefined
						? "external"
						: writer === client
							? "self"
							: "peer";
				if (origin === "external") invalidateSession(slug);
				try {
					controller.enqueue(
						encoder.encode(`data: ${JSON.stringify({ origin })}\n\n`),
					);
				} catch {
					closed = true;
				}
			};

			const watcher = watch(path.dirname(file), () => {
				clearTimeout(timer);
				timer = setTimeout(check, SETTLE_MS);
			});
			const poll = setInterval(check, POLL_MS);

			const stop = () => {
				closed = true;
				clearTimeout(timer);
				clearInterval(poll);
				watcher.close();
			};
			const end = () => {
				stop();
				try {
					controller.close();
				} catch {
					return;
				}
			};
			cancel = stop;
			watcher.on("error", end);
			request.signal.addEventListener("abort", end);
		},
	});

	return new Response(stream, {
		headers: {
			"content-type": "text/event-stream",
			"cache-control": "no-cache",
			connection: "keep-alive",
		},
	});
};
