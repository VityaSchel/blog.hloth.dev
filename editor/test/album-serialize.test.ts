import { describe, expect, test } from "bun:test";
import { Fragment, type Node as PmNode } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import {
	createBaseline,
	serializeBlock,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import { loaded } from "./doc-fixture";

const CAROUSEL = `<Carousel>
	<Image alt="one" src={one} />
	<Image alt="two" src={two} />
</Carousel>`;
const GALLERY = `<Gallery>
	<Image src={one} alt="one" />
	<Image src={two} alt="two" />
</Gallery>`;
const CALLOUT = `<Callout icon="smarty">
	Note.

	<Image src={one} alt="c" />
</Callout>`;

const first = (source: string): PmNode => loaded(`${source}\n`).doc.firstChild!;
const doc = (children: PmNode[]) =>
	schema.nodes.doc.create(null, Fragment.fromArray(children));

describe("albums serialize with their items on adjacent lines", () => {
	test.each([
		["Carousel", CAROUSEL],
		["Gallery", GALLERY],
	])("a fresh %s is written tight", (_, source) => {
		expect(serializeBlock(first(source))).toBe(source);
	});

	test("a Callout keeps its blank line before a component", () => {
		expect(serializeBlock(first(CALLOUT))).toBe(CALLOUT);
	});

	test("a carousel re-created after a deletion keeps the post's tight form", () => {
		const source = `Intro.\n\n${CAROUSEL}\n\nOutro.\n`;
		const { baseline, doc: original } = loaded(source);
		const blocks: PmNode[] = [];
		original.forEach((node) => blocks.push(node));
		const without = doc(blocks.filter((_, index) => index !== 1));
		const deleted = serializeDoc(without, baseline);
		const restored = serializeDoc(original, createBaseline(deleted));
		expect(restored).toBe(source);
	});
});
