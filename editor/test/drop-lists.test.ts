import { describe, expect, test } from "bun:test";
import { byName, byText, find } from "./doc-fixture";
import { drop } from "./drop-fixture";

describe("drops keep markdown lists apart or joined like the page", () => {
	test("moving the block that split two lists joins them", () => {
		const file = drop(
			'- a\n\n<Callout icon="smarty">Note</Callout>\n\n- b\n\nAfter.\n',
			(doc) => find(doc, byName("callout")),
			(doc) => ({ kind: "sibling", parent: null, index: doc.childCount }),
		);
		expect(file).toBe(
			'- a\n- b\n\nAfter.\n\n<Callout icon="smarty">Note</Callout>\n',
		);
	});

	test("an item dropped right after a list of its type joins it", () => {
		const file = drop(
			"- a\n- b\n\nMiddle.\n\n- c\n",
			(doc) => find(doc, byText("listItem", "c")),
			() => ({ kind: "sibling", parent: null, index: 1 }),
		);
		expect(file).toBe("- a\n- b\n- c\n\nMiddle.\n");
	});

	test("lists of different types stay apart", () => {
		const file = drop(
			"- a\n\nMiddle.\n\n1. b\n",
			(doc) => find(doc, byText("paragraph", "Middle")),
			() => ({ kind: "sibling", parent: null, index: 0 }),
		);
		expect(file).toBe("Middle.\n\n- a\n\n1. b\n");
	});

	test("a block dropped into a one-line Callout unfolds it", () => {
		const file = drop(
			'<Callout icon="smarty">Note</Callout>\n\n<Image src={one} alt="c" />\n',
			(doc) => find(doc, byName("image")),
			(doc) => ({
				kind: "sibling",
				parent: find(doc, byName("callout")),
				index: 1,
			}),
		);
		expect(file).toBe(
			'<Callout icon="smarty">\n\tNote\n\n\t<Image src={one} alt="c" />\n</Callout>\n',
		);
	});
});
