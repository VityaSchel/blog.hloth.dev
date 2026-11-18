import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import { dropPlacements, planDrop } from "../src/chrome/drop-rules";
import { dropBlock } from "../src/chrome/drop-move";
import { byName, byText, find } from "./doc-fixture";
import { drop, load } from "./drop-fixture";

const LIST = "- Fruit\n- Dairy\n- Milk\n\nAfter.\n";

describe("drop rules", () => {
	test("a list item dropped outside any list becomes a one-item list", () => {
		const file = drop(
			"Before.\n\n1. First\n2. Second\n\nAfter.\n",
			(doc) => find(doc, byText("listItem", "Second")),
			() => ({ kind: "sibling", parent: null, index: 0 }),
		);
		expect(file).toBe("1. Second\n\nBefore.\n\n1. First\n\nAfter.\n");
	});

	test("a pointer to the right nests the item as a child, otherwise as a sibling", () => {
		const child = drop(
			LIST,
			(doc) => find(doc, byText("listItem", "Milk")),
			(doc) => ({
				kind: "child",
				item: find(doc, byText("listItem", "Fruit")),
			}),
		);
		expect(child).toBe("- Fruit\n  - Milk\n- Dairy\n\nAfter.\n");
		const sibling = drop(
			LIST,
			(doc) => find(doc, byText("listItem", "Milk")),
			(doc) => ({
				kind: "sibling",
				parent: find(doc, byName("list")),
				index: 1,
			}),
		);
		expect(sibling).toBe("- Fruit\n- Milk\n- Dairy\n\nAfter.\n");
	});

	test("a paragraph dropped as a child becomes a tight nested item", () => {
		const file = drop(
			LIST,
			(doc) => find(doc, byText("paragraph", "After")),
			(doc) => ({
				kind: "child",
				item: find(doc, byText("listItem", "Dairy")),
			}),
		);
		expect(file).toBe("- Fruit\n- Dairy\n  - After.\n- Milk\n");
	});

	test("a component dropped between items splits the list", () => {
		const file = drop(
			'- a\n- b\n\n<Callout icon="smarty">Note</Callout>\n',
			(doc) => find(doc, byName("callout")),
			(doc) => ({
				kind: "sibling",
				parent: find(doc, byName("list")),
				index: 1,
			}),
		);
		expect(file).toBe('- a\n\n<Callout icon="smarty">Note</Callout>\n\n- b\n');
	});

	test("code blocks, tables and footnotes take no component; list items do after their text", () => {
		const { doc } = load(
			'Text[^1]\n\n```\ncode\n```\n\n| a | b |\n| - | - |\n| c | d |\n\n- a\n  - b\n  - c\n\n<Callout icon="smarty">Note</Callout>\n\n[^1]: Note.\n',
		);
		const callout = find(doc, byName("callout"));
		const placements = dropPlacements(doc, callout);
		const hosts = placements.map((placement) =>
			placement.kind === "child"
				? "child"
				: placement.parent === null
					? "doc"
					: doc.nodeAt(placement.parent)!.type.name,
		);
		expect(new Set(hosts)).toEqual(new Set(["doc", "listItem"]));
		expect(hosts.filter((host) => host === "doc").length).toBe(doc.childCount);
		for (const placement of placements)
			if (placement.kind === "sibling" && placement.parent !== null)
				expect(placement.index).toBeGreaterThan(0);
	});

	test("slots accept only what the component spec allows", () => {
		const { doc } = load(
			'<Callout icon="smarty">Note</Callout>\n\n<Carousel>\n  <Image src={one} alt="a" />\n  <Image src={one} alt="b" />\n</Carousel>\n\n<Image src={one} alt="c" />\n\n## Heading\n',
		);
		const carousel = find(doc, byName("carousel"));
		const heading = find(doc, byName("heading"));
		const image = find(doc, (node) =>
			JSON.stringify(node.attrs).includes('"c"'),
		);
		const into = (source: number, index: number) =>
			planDrop(doc, source, { kind: "sibling", parent: carousel, index });
		expect(into(heading, 1)).toBeNull();
		expect(into(image, 1)).not.toBeNull();
		const callout = find(doc, byName("callout"));
		expect(
			planDrop(doc, heading, { kind: "sibling", parent: callout, index: 1 }),
		).not.toBeNull();
	});

	test("the last image cannot leave a Panorama", () => {
		const { doc } = load(
			'<Panorama>\n  <Image src={one} alt="p" />\n</Panorama>\n\nAfter.\n',
		);
		const image = find(doc, byName("image"));
		expect(dropPlacements(doc, image)).toEqual([]);
	});

	test("footnote definitions are never dragged and never receive drops", () => {
		const { doc } = load("Text[^1]\n\nMore.\n\n[^1]: Note.\n");
		const definition = find(doc, byName("footnoteDefinition"));
		expect(dropPlacements(doc, definition)).toEqual([]);
		const more = find(doc, byText("paragraph", "More"));
		const section = find(doc, byName("footnotes"));
		expect(
			planDrop(doc, more, { kind: "sibling", parent: section, index: 0 }),
		).toBeNull();
	});

	test("an image moves into a quote and back out", () => {
		const into = drop(
			'> Quoted.\n\n<Image src={one} alt="c" />\n',
			(doc) => find(doc, byName("image")),
			(doc) => ({
				kind: "sibling",
				parent: find(doc, byName("blockquote")),
				index: 1,
			}),
		);
		expect(into).toBe('> Quoted.\n>\n> <Image src={one} alt="c" />\n');
		const out = drop(
			'> Quoted.\n>\n> <Image src={one} alt="c" />\n\nAfter.\n',
			(doc) => find(doc, byName("image")),
			(doc) => ({ kind: "sibling", parent: null, index: doc.childCount }),
		);
		expect(out).toContain('> Quoted.\n\nAfter.\n\n<Image src={one} alt="c" />');
	});

	test("dropping a block onto its own gap changes nothing", () => {
		const { doc } = load("A.\n\nB.\n");
		const state = EditorState.create({ doc });
		const b = find(doc, byText("paragraph", "B"));
		for (const index of [1, 2])
			expect(
				dropBlock(state, b, { kind: "sibling", parent: null, index }),
			).toBe(null);
	});
});
