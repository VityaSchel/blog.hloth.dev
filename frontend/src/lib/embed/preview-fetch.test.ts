import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { previewFetcher, type PreviewFetch } from "./preview-fetch";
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

	test("a page over the size limit fails and writes nothing", async () => {
		const big = "x".repeat(1_000_001);
		const jobs = previewFetcher(
			out,
			site({
				"example.com/big": () =>
					new Response(new Blob([big]).stream(), {
						headers: { "content-type": "text/html" },
					}),
			}),
		);
		await expect(jobs.link("https://example.com/big").run()).rejects.toThrow(
			"is over 1000000 bytes",
		);
		expect(await readdir(out)).toEqual([]);
	});

	test("a declared length over the limit fails before reading", async () => {
		const jobs = previewFetcher(
			out,
			site({
				"example.com/huge": () =>
					new Response("<title>x</title>", {
						headers: {
							"content-type": "text/html",
							"content-length": "2000000",
						},
					}),
			}),
		);
		await expect(jobs.link("https://example.com/huge").run()).rejects.toThrow(
			"is over 1000000 bytes",
		);
	});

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
