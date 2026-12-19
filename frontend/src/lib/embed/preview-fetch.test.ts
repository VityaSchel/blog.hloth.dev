import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	MAX_JSON_BYTES,
	MAX_PAGE_BYTES,
	previewFetcher,
	type PreviewFetch,
} from "./preview-fetch";
import { linkKey } from "./preview-keys";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
const VIDEO = "abcdefghijk";

let out = "";
let asked: string[] = [];

beforeEach(async () => {
	out = await mkdtemp(path.join(tmpdir(), "preview-fetch-"));
	asked = [];
});
afterEach(() => rm(out, { recursive: true, force: true }));

const site =
	(routes: Record<string, () => Response>): PreviewFetch =>
	async (url) => {
		asked.push(url);
		const { host, pathname } = new URL(url);
		const route = routes[`${host}${pathname}`];
		return route ? route() : new Response("missing", { status: 404 });
	};

const image = () =>
	new Response(JPEG, { headers: { "content-type": "image/jpeg" } });
const page = (html: string) => () =>
	new Response(html, { headers: { "content-type": "text/html" } });

const entry = async (name: string) =>
	JSON.parse(await readFile(path.join(out, name), "utf8"));

describe("previewFetcher", () => {
	test("a YouTube preview is the oembed title and the first thumbnail that answers", async () => {
		const jobs = previewFetcher(
			out,
			site({
				"www.youtube.com/oembed": () => Response.json({ title: "A video" }),
				[`i.ytimg.com/vi/${VIDEO}/hq720.jpg`]: image,
			}),
		);
		const url = `https://youtu.be/${VIDEO}`;
		const job = jobs.embed({ kind: "youtube", id: VIDEO }, url, url);
		expect(job.name).toBe(`youtube-${VIDEO}.json`);
		await job.run();
		expect(await entry(job.name)).toMatchObject({
			kind: "youtube",
			url,
			title: "A video",
			image: `youtube-${VIDEO}.jpg`,
		});
		expect((await readdir(out)).sort()).toEqual([
			`youtube-${VIDEO}.jpg`,
			`youtube-${VIDEO}.json`,
		]);
		expect(asked[1]).toEndWith("/maxresdefault.jpg");
	});

	test("a rich link resolves a relative og:image against the page", async () => {
		const url = "https://example.com/post";
		const jobs = previewFetcher(
			out,
			site({
				"example.com/post": page(
					'<title>A &amp; B</title><meta property="og:image" content="/cover.jpg"><meta property="og:site_name" content="Example"><meta name="description" content="About it">',
				),
				"example.com/cover.jpg": image,
			}),
		);
		const job = jobs.link(url);
		await job.run();
		expect(await entry(`${linkKey(url)}.json`)).toMatchObject({
			kind: "link",
			url,
			title: "A & B",
			siteName: "Example",
			description: "About it",
			image: `${linkKey(url)}.jpg`,
		});
	});

	const HEAD = "<title>Big</title>";
	const html = (body: BodyInit, headers = {}) =>
		new Response(body, {
			headers: { "content-type": "text/html", ...headers },
		});
	const linkTitle = async (answer: () => Response) => {
		const url = "https://example.com/big";
		const job = previewFetcher(out, site({ "example.com/big": answer })).link(
			url,
		);
		await job.run();
		return (await entry(job.name)).title as string;
	};

	test("a page of several megabytes is read whole", async () => {
		const padding = "x".repeat(MAX_PAGE_BYTES - HEAD.length);
		expect(await linkTitle(() => html(padding + HEAD))).toBe("Big");
	});

	test("a page over the limit is read up to it, whatever length it declares", async () => {
		let sent = 0;
		const endless = () =>
			new ReadableStream<Uint8Array>({
				start: (controller) =>
					controller.enqueue(new TextEncoder().encode(HEAD)),
				pull: (controller) => {
					const chunk = new Uint8Array(1_000_000).fill(120);
					sent += chunk.length;
					controller.enqueue(chunk);
				},
			});
		const declared = { "content-length": "900000000" };
		expect(await linkTitle(() => html(endless(), declared))).toBe("Big");
		expect(sent).toBeLessThan(MAX_PAGE_BYTES + 3_000_000);
	});

	test("nothing past the limit counts", async () => {
		const padding = "x".repeat(MAX_PAGE_BYTES);
		expect(await linkTitle(() => html(padding + HEAD))).toBe("example.com");
	});

	test.each([
		["sent", {}],
		["declared", { "content-length": String(MAX_JSON_BYTES + 1) }],
	])(
		"an oembed answer %s over its limit fails and writes nothing",
		async (kind, headers) => {
			const title = kind === "sent" ? "x".repeat(MAX_JSON_BYTES) : "x";
			const jobs = previewFetcher(
				out,
				site({
					"www.youtube.com/oembed": () =>
						new Response(JSON.stringify({ title }), { headers }),
				}),
			);
			const url = `https://youtu.be/${VIDEO}`;
			await expect(
				jobs.embed({ kind: "youtube", id: VIDEO }, url, url).run(),
			).rejects.toThrow(`is over ${MAX_JSON_BYTES} bytes`);
			expect(await readdir(out)).toEqual([]);
		},
	);

	test("an error status names the status", async () => {
		const jobs = previewFetcher(out, site({}));
		await expect(jobs.link("https://example.com/gone").run()).rejects.toThrow(
			"answered 404",
		);
	});

	test("Spotify reads the cover from oembed and the artist from the page", async () => {
		const link = "https://open.spotify.com/track/abc";
		const jobs = previewFetcher(
			out,
			site({
				"open.spotify.com/oembed": () =>
					Response.json({
						title: "A song",
						thumbnail_url: "https://i.scdn.co/image/abc",
					}),
				"i.scdn.co/image/abc": image,
				"open.spotify.com/track/abc": page(
					'<meta name="music:musician_description" content="An artist">',
				),
			}),
		);
		const job = jobs.embed({ kind: "spotify", id: "abc" }, link, link);
		await job.run();
		expect(await entry("spotify-abc.json")).toMatchObject({
			title: "A song",
			subtitle: "An artist",
			image: "spotify-abc.jpg",
		});
	});
});
