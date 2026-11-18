import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { dropPlacements, type Placement } from "../src/chrome/drop-rules";
import { dropBlock } from "../src/chrome/drop-move";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import { stripSpans } from "../src/mdx-doc/spans";
import {
	blankTailStart,
	withTrailingParagraph,
} from "../src/mdx-doc/normalize";
import { trailingParagraph } from "../src/plugins/trailing";
import { byName, byText, find } from "./doc-fixture";
import { load } from "./drop-fixture";

const BODY =
	'Text.[^1]\n\n<Image src={one} alt="c" />\n\n<Callout icon="smarty">Note</Callout>\n\n- a\n- b\n\nLast words.\n\n[^1]: Note.\n';

const SOURCES: Record<string, (doc: PmNode) => number> = {
	image: (doc) => find(doc, byName("image")),
	callout: (doc) => find(doc, byName("callout")),
	item: (doc) => find(doc, byText("listItem", "b")),
};

const docGaps = (doc: PmNode, source: number) =>
	dropPlacements(doc, source).filter(
		(placement): placement is Extract<Placement, { kind: "sibling" }> =>
			placement.kind === "sibling" && placement.parent === null,
	);

const gapStart = (doc: PmNode, index: number) => {
	let at = 0;
	for (let child = 0; child < index; child += 1)
		at += doc.child(child).nodeSize;
	return at;
};

describe("drops toward the footnotes stay before the trailing blank paragraph", () => {
	for (const [name, source] of Object.entries(SOURCES))
		test(`${name} dragged to the end twice keeps the file and the editor in step`, () => {
			const { baseline, doc } = load(BODY);
			let state = EditorState.create({
				doc: withTrailingParagraph(doc),
				plugins: [trailingParagraph()],
			});
			for (let round = 0; round < 2; round += 1) {
				const from = source(state.doc);
				const gaps = docGaps(state.doc, from);
				for (const gap of gaps)
					expect(gapStart(state.doc, gap.index)).toBeLessThanOrEqual(
						blankTailStart(state.doc),
					);
				const tr = dropBlock(state, from, gaps.at(-1)!);
				if (tr) state = state.apply(tr);
				const file = serializeDoc(state.doc, baseline);
				const reparsed = withTrailingParagraph(
					stripSpans(docFromBaseline(createBaseline(file))),
				);
				expect(reparsed.toJSON()).toEqual(stripSpans(state.doc).toJSON());
			}
		});
});
