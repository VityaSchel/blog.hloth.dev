import { describe, expect, test } from "bun:test";
import { alignBlocks } from "../src/mdx-doc/serialize/align";
import { loaded } from "./doc-fixture";

const albumsOf = (source: string) => {
	const { doc } = loaded(source);
	return [...doc.children];
};

const S =
	'<Carousel caption="Trip">\n\t<Image src={a} alt="1" />\n\t<Image src={a} alt="2" />\n\t<Image src={a} alt="3" />\n</Carousel>';
const SPLIT =
	'<Carousel>\n\t<Image src={a} alt="2" />\n</Carousel>\n\n<Carousel caption="Trip">\n\t<Image src={a} alt="1" />\n\t<Image src={a} alt="3" />\n</Carousel>';
const GALLERY = '<Gallery>\n\t<Image src={a} alt="g" />\n</Gallery>';

describe("album runs pair by tag and shared items, not by position", () => {
	test("a new album dropped above its source leaves the source paired", () => {
		const pairs = alignBlocks(albumsOf(SPLIT), albumsOf(S));
		expect(pairs).toEqual([null, { index: 0, kind: "changed" }]);
	});

	test("an emptied carousel merged into the next gallery pairs the gallery", () => {
		const merged =
			'<Gallery>\n\t<Image src={a} alt="1" />\n\t<Image src={a} alt="g" />\n</Gallery>';
		const pairs = alignBlocks(albumsOf(merged), albumsOf(`${S}\n\n${GALLERY}`));
		expect(pairs).toEqual([{ index: 1, kind: "changed" }]);
	});

	test("runs without albums still pair by position", () => {
		const pairs = alignBlocks(
			albumsOf("A *x*.\n\nB *y*."),
			albumsOf("A.\n\nB."),
		);
		expect(pairs).toEqual([
			{ index: 0, kind: "changed" },
			{ index: 1, kind: "changed" },
		]);
	});
});
