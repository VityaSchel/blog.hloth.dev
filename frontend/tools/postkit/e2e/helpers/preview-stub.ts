import {
	createServer,
	type IncomingMessage,
	type ServerResponse,
} from "node:http";
import { readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Page } from "@playwright/test";
import { contentDirectory, fixturesRoot } from "./paths";

export const PREVIEW_STUB_HEADER = "x-postkit-preview-stub";

const COVER = readFileSync(
	path.join(fixturesRoot, "previews/spotify-4uLU6hMCjMI75M1A2tKUQC.jpg"),
);

export type StubOptions = { delayMs?: number; fail?: boolean };

type Reply = { status: number; type: string; body: string | Buffer };

const html = (title: string, extra = "") => ({
	status: 200,
	type: "text/html; charset=utf-8",
	body: `<!doctype html><html><head><title>${title}</title>${extra}</head><body></body></html>`,
});

const json = (value: object) => ({
	status: 200,
	type: "application/json",
	body: JSON.stringify(value),
});

const reply = (host: string, url: URL): Reply => {
	const at = url.pathname;
	if (host === "www.youtube.com" && at === "/oembed") {
		const id = new URL(url.searchParams.get("url")!).searchParams.get("v");
		return json({ title: `Stub video ${id}` });
	}
	if (host === "open.spotify.com" && at === "/oembed") {
		const id = url.searchParams.get("url")!.split("/").pop();
		return json({
			title: `Stub track ${id}`,
			thumbnail_url: `https://i.scdn.co/image/${id}`,
		});
	}
	if (host === "open.spotify.com")
		return html(
			"Spotify",
			'<meta name="music:musician_description" content="Stub artist" />',
		);
	if (host === "i.ytimg.com" || host === "i.scdn.co" || at.endsWith(".jpg"))
		return { status: 200, type: "image/jpeg", body: COVER };
	const page = at.slice(1) || "home";
	return html(
		`Stub page ${page}`,
		`<meta property="og:site_name" content="Stub site" /><meta name="description" content="A page the preview stub serves." /><meta property="og:image" content="/${page}.jpg" />`,
	);
};

export type PreviewStub = {
	origin: string;
	requests: string[];
	set: (options: StubOptions) => void;
	close: () => Promise<void>;
};

export const startPreviewStub = async (
	page: Page,
	initial: StubOptions = {},
): Promise<PreviewStub> => {
	let options = initial;
	const requests: string[] = [];
	const server = createServer(
		(request: IncomingMessage, response: ServerResponse) => {
			const [, host = "", ...rest] = (request.url ?? "/").split("/");
			const url = new URL(`https://${host}/${rest.join("/")}`);
			requests.push(`${host}${url.pathname}`);
			setTimeout(() => {
				const { status, type, body } = options.fail
					? { status: 503, type: "text/plain", body: "stub down" }
					: reply(host, url);
				response.writeHead(status, { "content-type": type });
				response.end(body);
			}, options.delayMs ?? 0);
		},
	);
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	await page.route("**/_editor/preview", (route) =>
		route.continue({
			headers: { ...route.request().headers(), [PREVIEW_STUB_HEADER]: origin },
		}),
	);
	return {
		origin,
		requests,
		set: (next) => (options = next),
		close: async () => {
			await page.unroute("**/_editor/preview").catch(() => undefined);
			server.closeAllConnections();
			await new Promise<void>((resolve) => server.close(() => resolve()));
		},
	};
};

export const forgetPreviews = (...files: string[]) =>
	Promise.all(
		files.map((file) =>
			rm(path.join(contentDirectory("previews"), file), { force: true }),
		),
	);

export const savedPreview = (file: string) =>
	path.join(contentDirectory("previews"), file);
