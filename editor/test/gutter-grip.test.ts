import { describe, expect, test } from "bun:test";
import { Schema } from "prosemirror-model";
import { describeBlock, gripCopy } from "../src/chrome/gutter-grip";

const schema = new Schema({
	nodes: {
		doc: { content: "block+" },
		paragraph: { group: "block", content: "text*" },
		heading: {
			group: "block",
			content: "text*",
			attrs: { level: { default: 1 } },
		},
		imageBlock: { group: "block" },
		text: {},
	},
});

describe("gutter grip copy", () => {
	test("the tooltip teaches / and ⌘/", () => {
		expect(gripCopy(false)).toEqual({
			tip: "Drag to move · Click for actions",
			keys: "Mod-/",
			hint: "/ inserts a block below · ⇧-click selects through here",
		});
	});

	test("a footnote grip does not drag and offers no insert", () => {
		const copy = gripCopy(true);
		expect(copy.tip).not.toContain("Drag");
		expect(copy.hint).not.toContain("inserts");
	});

	test.each([
		[
			schema.node(
				"paragraph",
				null,
				schema.text("Itatur? Quiatae cullecum rem ent aut odis"),
			),
			"Paragraph: Itatur? Quiatae cullecum rem…",
		],
		[
			schema.node("heading", { level: 2 }, schema.text("Headings")),
			"Heading 2: Headings",
		],
		[schema.node("paragraph"), "Paragraph"],
		[schema.node("imageBlock"), "Image block"],
	])("describes %#", (node, expected) => {
		expect(describeBlock(node)).toBe(expected);
	});
});
