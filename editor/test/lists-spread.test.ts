import { describe, expect, test } from "bun:test";
import type { Node as PmNode } from "prosemirror-model";
import { needsSpread } from "../src/chrome/drop-lists";
import { schema } from "../src/mdx-doc/schema";
import { stripSpans } from "../src/mdx-doc/spans";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import { load } from "./drop-fixture";

const BLOCKS = {
	paragraph: "Para.",
	code: "```\ncode\n```",
	quote: "> quote",
	list: "- x",
	callout: '<Callout icon="smarty">Note</Callout>',
	longCallout: '<Callout icon="smarty">\n\tNote\n\n\tMore\n</Callout>',
	image: '<Image src={one} alt="c" />',
	caption: '<Image src={one} alt="c">\n\tCaption\n</Image>',
};

const sample = (markdown: string) => load(`${markdown}\n`).doc.firstChild!;

const { list, listItem, paragraph, doc: docType } = schema.nodes;

const roundTrips = (children: PmNode[]) => {
	const probe = listItem.create({ spread: false }, children);
	const item = listItem.create({ spread: needsSpread(probe) }, children);
	const tail = listItem.create(null, paragraph.create(null, schema.text("b")));
	const doc = docType.create(null, list.create(null, [item, tail]));
	const file = serializeDoc(doc, load("Start.\n").baseline);
	const parsed = stripSpans(docFromBaseline(createBaseline(file)));
	return (
		JSON.stringify(parsed.firstChild!.toJSON()) ===
		JSON.stringify(stripSpans(doc).firstChild!.toJSON())
	);
};

describe("list items pick tight or loose like markdown does", () => {
	const nodes = Object.entries(BLOCKS).map(
		([name, markdown]) => [name, sample(markdown)] as const,
	);
	for (const [left, first] of nodes)
		test(`${left} followed by every block keeps the item's structure`, () => {
			const broken = nodes
				.filter(([, second]) => !roundTrips([first, second]))
				.map(([right]) => right);
			expect(broken).toEqual([]);
		});

	test("a code block after the item's text needs no blank line", () => {
		const item = listItem.create(null, [
			paragraph.create(null, schema.text("a")),
			sample(BLOCKS.code),
		]);
		expect(needsSpread(item)).toBe(false);
	});
});
