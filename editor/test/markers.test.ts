import { describe, expect, test } from "bun:test";
import { schema } from "../src/mdx-doc/schema";
import {
	createBaseline,
	serializeDoc,
	serializeLineage,
} from "../src/mdx-doc/serialize";
import { loaded, typeAfter } from "./doc-fixture";

const GIGGITY = `Intro.\n\n<Callout icon="giggity">*Giggity.*</Callout>\n\nOutro.\n`;
const PLAIN = `*Plainword emphasis.* and __strong__\n`;
const BULLETS = `* one\n* two\n\nAfter.\n`;

describe("the source's emphasis and strong markers survive an edit", () => {
	test("a one-line component keeps its asterisk emphasis", () => {
		const { baseline, doc } = loaded(GIGGITY);
		expect(serializeDoc(typeAfter(doc, "Gig", "X"), baseline)).toBe(
			`Intro.\n\n<Callout icon="giggity">*GigXgity.*</Callout>\n\nOutro.\n`,
		);
	});

	test("a plain paragraph keeps its emphasis and strong markers", () => {
		const { baseline, doc } = loaded(PLAIN);
		expect(serializeDoc(typeAfter(doc, "Plain", "X"), baseline)).toBe(
			`*PlainXword emphasis.* and __strong__\n`,
		);
	});
});

describe("undo after a save restores the bytes first loaded", () => {
	const roundTrip = (source: string, needle: string) => {
		const original = loaded(source);
		const { source: edited, lineage } = serializeLineage(
			{
				doc: typeAfter(original.doc, needle, "X"),
				frontmatter: null,
				declarations: original.baseline.declarations,
			},
			original.baseline,
		);
		expect(edited).not.toBe(source);
		const saved = createBaseline(edited, lineage);
		return serializeDoc(original.doc, saved);
	};

	test("a component edit undone", () => {
		expect(roundTrip(GIGGITY, "Gig")).toBe(GIGGITY);
	});

	test("a block whose serializer would normalise it", () => {
		expect(roundTrip(BULLETS, "on")).toBe(BULLETS);
	});

	test("a block never borrows the bytes of an identical sibling", () => {
		const source = `<Callout icon="a">\n\n</Callout>\n\n<Callout icon="a">x</Callout>\n`;
		const { baseline, doc } = loaded(source);
		const emptied = schema.nodes.doc.create(null, [doc.child(0), doc.child(0)]);
		expect(serializeDoc(emptied, baseline)).not.toBe(
			`<Callout icon="a">\n\n</Callout>\n\n<Callout icon="a">\n\n</Callout>\n`,
		);
	});
});
