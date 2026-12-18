import { describe, expect, test } from "bun:test";
import {
	confidentMatch,
	filterInsertables,
	fuzzyOnly,
	rankFlat,
	rankInsertable,
} from "../src/chrome/palette";
import { allInsertables, insertables } from "../src/chrome/insertables";
import { ACCEPT } from "../src/media/client";
import { planInsert } from "../src/chrome/insert-plan";
import { registry } from "../src/commands/registry";
import { lineEditor } from "./trigger-fixture";

const labels = (query: string) =>
	filterInsertables(query).map((item) => item.label);

describe("insert palette filtering", () => {
	test("an empty query keeps every item in declaration order", () => {
		expect(labels("")).toEqual(allInsertables.map((item) => item.label));
	});

	test("a prefix query keeps only the matching items", () => {
		expect(labels("call")).toEqual(["Callout"]);
		expect(labels("  CALL ")).toEqual(["Callout"]);
	});

	test("word starts and keywords outrank inner substrings", () => {
		expect(labels("ca")).toEqual(["Carousel", "Callout", "Rich link"]);
		expect(labels("h").slice(0, 6)).toEqual([
			"Heading 1",
			"Heading 2",
			"Heading 3",
			"Heading 4",
			"Heading 5",
			"Heading 6",
		]);
	});

	test("headings and lists match their labels and shorthands", () => {
		expect(labels("h2")).toEqual(["Heading 2"]);
		expect(labels("heading")).toHaveLength(6);
		expect(labels("list")).toEqual(["Bulleted list", "Numbered list"]);
		expect(labels("bullet")).toEqual(["Bulleted list"]);
		expect(labels("numbered")).toEqual(["Numbered list"]);
	});

	test("a query that matches nothing yields no items", () => {
		expect(labels("zzz")).toEqual([]);
		expect(rankInsertable("Callout", "zzz")).toBe(0);
	});
});

const ALIASES: Record<string, string[]> = {
	Image: ["img", "pic", "photo", "picture"],
	Video: ["vid", "movie", "mov"],
	Carousel: ["slides"],
	Gallery: ["gallery", "grid", "album", "photos"],
	Panorama: ["wide", "pano"],
	Callout: ["note", "tip", "warning"],
	Embed: ["yt", "youtube", "spotify", "tweet", "iframe"],
	"Rich link": ["link", "card", "bookmark"],
	Attachments: ["files", "downloads"],
	"Heading 1": ["h1"],
	"Heading 6": ["h6"],
	"Bulleted list": ["ul", "bullet"],
	"Numbered list": ["ol", "ordered"],
	Quote: ["blockquote"],
	"Code block": ["code", "pre", "fence"],
	Table: ["tbl"],
	Divider: ["hr", "---", "rule", "line"],
	Footnote: ["fn", "ref"],
};

describe("insertables (chrome §7.3)", () => {
	test("every description fits 36 characters and no row keeps a hint", () => {
		for (const item of allInsertables) {
			expect(item.description.length).toBeLessThanOrEqual(36);
			expect("hint" in item).toBe(false);
		}
	});

	test("the groups are Media, Blocks and Text, H4 to H6 included", () => {
		expect(insertables.map((group) => group.label)).toEqual([
			"Media",
			"Blocks",
			"Text",
		]);
		expect(labels("heading")).toContain("Heading 6");
		const image = allInsertables.find((item) => item.label === "Image");
		expect(image?.description).toBe("Any photo, re-encoded as AVIF");
	});

	test("every alias ranks its row first", () => {
		for (const [label, aliases] of Object.entries(ALIASES))
			for (const alias of aliases)
				expect([alias, rankFlat(alias)[0]?.label]).toEqual([alias, label]);
	});

	test("grid finds the Gallery first and still finds the Table", () => {
		expect(labels("grid")[0]).toBe("Gallery");
		expect(labels("grid")).toContain("Table");
	});

	test("every chord shown comes from the registry", () => {
		const ids = new Set(registry.map((entry) => entry.id));
		for (const item of allInsertables)
			if (item.command) expect(ids.has(item.command)).toBe(true);
	});

	test("triggers are what the input rules turn into that block", () => {
		for (const item of allInsertables) {
			if (!item.trigger || item.kind !== "block") continue;
			const editor = lineEditor();
			editor.type(item.trigger);
			const block = editor.view.state.doc.firstChild!;
			expect([item.label, block.type.name]).toEqual([
				item.label,
				item.create().type.name,
			]);
		}
	});

	test("upload rows declare accept and multiple as chrome §7.5 says", () => {
		const uploads = Object.fromEntries(
			allInsertables.flatMap((item) =>
				item.kind === "upload"
					? [[item.label, [ACCEPT[item.accept], item.multiple]]]
					: [],
			),
		);
		expect(uploads).toEqual({
			Image: [ACCEPT.image, true],
			Video: [ACCEPT.video, false],
			Carousel: [ACCEPT.media, true],
			Gallery: [ACCEPT.media, true],
			Panorama: [ACCEPT.image, false],
			"Inline image": [ACCEPT.image, false],
		});
		for (const token of [".avif", ".heic", ".heif"])
			expect(ACCEPT.image.split(",")).toContain(token);
	});
});

describe("confident match (chrome §8.3)", () => {
	test("a label word or alias prefix is confident, a substring is not", () => {
		expect(confidentMatch("ta")).toBe(true);
		expect(rankFlat("ta")[0].label).toBe("Table");
		expect(confidentMatch("img")).toBe(true);
		expect(confidentMatch("h2")).toBe(true);
		expect(confidentMatch("")).toBe(false);
		expect(fuzzyOnly("ote")).toBe(true);
		expect(rankFlat("ote").length).toBeGreaterThan(0);
		expect(confidentMatch("ote")).toBe(false);
	});

	test("cd /tmp and /usr/bin lose the confident match", () => {
		expect(confidentMatch("t")).toBe(true);
		expect(confidentMatch("tm")).toBe(false);
		expect(confidentMatch("u")).toBe(true);
		expect(confidentMatch("us")).toBe(false);
		expect(confidentMatch("usr")).toBe(false);
	});
});

describe("planInsert", () => {
	const named = (...names: string[]) => names.map((name) => ({ name }));

	test("picked files go in natural file-name order", () => {
		const plan = planInsert(named("IMG_10", "IMG_2", "a.heic"), "carousel");
		expect(plan?.files.map((file) => file.name)).toEqual([
			"a.heic",
			"IMG_2",
			"IMG_10",
		]);
	});

	test("one image is an Image, several are one Carousel", () => {
		expect(planInsert(named("a.jpg"), "image")?.as).toBe("image");
		expect(planInsert(named("b.jpg", "a.jpg"), "image")?.as).toBe("carousel");
		expect(planInsert(named("a.jpg"), "carousel")?.as).toBe("carousel");
		expect(planInsert(named("b.jpg", "a.jpg"), "panorama")?.files).toEqual(
			named("a.jpg"),
		);
		expect(planInsert([], "image")).toBeNull();
	});
});
