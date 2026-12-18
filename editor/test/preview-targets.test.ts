import { describe, expect, test } from "bun:test";
import { schema } from "../src/mdx-doc/schema";
import { urlBlock } from "../src/chrome/paste-url";
import {
	addedTargets,
	docTargets,
	previewTarget,
	publicHttpUrl,
} from "../src/previews/targets";
import { docOf, paragraph } from "./doc-fixture";

const VIDEO = "https://www.youtube.com/watch?v=abcdefghijk";
const TRACK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";

const docWith = (...urls: [string, "embed" | "card"][]) =>
	schema.nodes.doc.create(null, [
		paragraph("text"),
		...urls.map(([url, kind]) => urlBlock(kind, url)),
	]);

describe("which blocks get a preview", () => {
	test("YouTube and Spotify embeds and any public http(s) rich link", () => {
		expect(previewTarget("Embed", VIDEO)).toEqual({
			name: "Embed",
			url: VIDEO,
		});
		expect(previewTarget("Embed", TRACK)).toEqual({
			name: "Embed",
			url: TRACK,
		});
		expect(previewTarget("RichLink", "https://example.com/a")).toEqual({
			name: "RichLink",
			url: "https://example.com/a",
		});
	});

	test("embeds with no saved preview kind, other schemes and private hosts are left alone", () => {
		expect(previewTarget("Embed", "https://x.com/a/status/1")).toBeNull();
		expect(previewTarget("Embed", "https://example.org")).toBeNull();
		expect(previewTarget("Image", VIDEO)).toBeNull();
		expect(previewTarget("RichLink", "ftp://example.com/a")).toBeNull();
		expect(previewTarget("RichLink", "")).toBeNull();
		for (const host of [
			"localhost:4321",
			"127.0.0.1",
			"192.168.1.2",
			"10.0.0.1",
			"172.20.0.1",
			"[::1]",
			"router.local",
			"intranet",
		])
			expect(publicHttpUrl(`http://${host}/a`)).toBe(false);
	});

	test("an Embed with a service, even a YouTube one, has no preview to fetch", () => {
		const doc = docOf(`<Embed url="${VIDEO}" service="YouTube" />\n`);
		expect(docTargets(doc).size).toBe(0);
	});

	test("Rich links inside other blocks count", () => {
		const doc = docOf(
			`<Attachments>\n\t<RichLink url="https://example.com/a" />\n</Attachments>\n`,
		);
		expect([...docTargets(doc).values()]).toEqual([
			{ name: "RichLink", url: "https://example.com/a" },
		]);
	});
});

describe("raw blocks", () => {
	test("an Embed or Rich link typed into a raw block's source counts", () => {
		const raw = schema.nodes.unknownBlock.create({
			mdastType: "mdxJsxFlowElement",
			value: `<Embed url="${VIDEO}" />\n<RichLink url="https://example.com/a" />\n<Embed url="${VIDEO}" service="YouTube" />`,
		});
		const doc = schema.nodes.doc.create(null, [paragraph("text"), raw]);
		expect([...docTargets(doc).values()]).toEqual([
			{ name: "Embed", url: VIDEO },
			{ name: "RichLink", url: "https://example.com/a" },
		]);
	});
});

describe("addedTargets", () => {
	test("a new block or a changed URL is added; a kept or removed one is not", () => {
		const before = docWith([VIDEO, "embed"]);
		expect(addedTargets(before, before)).toEqual([]);
		expect(addedTargets(before, docWith())).toEqual([]);
		expect(addedTargets(docWith(), before)).toEqual([
			{ name: "Embed", url: VIDEO },
		]);
		expect(addedTargets(before, docWith([TRACK, "embed"]))).toEqual([
			{ name: "Embed", url: TRACK },
		]);
		expect(addedTargets(before, docWith([VIDEO, "card"]))).toEqual([
			{ name: "RichLink", url: VIDEO },
		]);
	});

	test("a second block with the same URL adds nothing new", () => {
		const one = docWith([VIDEO, "embed"]);
		expect(
			addedTargets(one, docWith([VIDEO, "embed"], [VIDEO, "embed"])),
		).toEqual([]);
	});
});
