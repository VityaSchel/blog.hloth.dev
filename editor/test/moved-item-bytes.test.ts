import { describe, expect, test } from "bun:test";
import { Fragment } from "prosemirror-model";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { itemPositions } from "../src/media/carousel";
import { albums, POST, session } from "./album-items-fixture";

describe("an album item moved by any edit keeps its own bytes", () => {
	test("an item moved into another album is written as it was", () => {
		const { state, baseline, doc } = session(POST);
		const [carousel, gallery] = albums(doc);
		const from = itemPositions(carousel!)[2]!;
		const item = doc.nodeAt(from)!;
		const tr = state.tr.insert(itemPositions(gallery!)[1]!, item);
		tr.delete(from, from + item.nodeSize);
		const file = serializeDoc(tr.doc, baseline);
		expect(file).toContain(
			'\t<Image src={one} alt="g1" />\n\t<Image src={three} alt=\'three\' />\n\t<Image src={two} alt="g2" />',
		);
		expect(file.replace("\t<Image src={three} alt='three' />\n", "")).toBe(
			POST.replace("\t<Image src={three} alt='three' />\n", ""),
		);
	});

	test("items wrapped into a new album keep their layout", () => {
		const { state, baseline, doc } = session(POST);
		const [carousel] = albums(doc);
		const items = carousel!.node.content;
		const album = carousel!.node.type.create(
			{ name: "Carousel" },
			Fragment.from([items.child(1), items.child(2)]),
		);
		const end = doc.content.size;
		const tr = state.tr.insert(end, album);
		const file = serializeDoc(tr.doc, baseline);
		expect(
			file.endsWith(
				"<Carousel>\n\t<Image\n\t\tsrc={two}\n\t\talt=\"two\"\n\t\tblur\n\t>\n\t\tSecond *caption*\n\t</Image>\n\t<Image src={three} alt='three' />\n</Carousel>\n",
			),
		).toBe(true);
	});
});
