import { describe, expect, test } from "bun:test";
import { Fragment, type Node as PmNode } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { childrenOf } from "../src/mdx-doc/to-mdast";
import { stripSpans } from "../src/mdx-doc/spans";
import { importStatement } from "../src/mdx-doc/declarations";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
	serializeLineage,
} from "../src/mdx-doc/serialize";
import { paragraph } from "./doc-fixture";

const SOURCE = `---
title: "Hoisted"
readTime: 4
---

Intro paragraph.

[docs]: https://example.org/docs

import first from "./first.avif";

<Image src={first} alt="First" />

A paragraph with a [reference][docs] to the docs.

Closing paragraph.
`;

const baseline = createBaseline(SOURCE);
const blocks = () => childrenOf(stripSpans(docFromBaseline(baseline)));
const doc = (children: PmNode[]) =>
	schema.nodes.doc.create(null, Fragment.fromArray(children));

describe("hidden source is hoisted out of the document", () => {
	test("the document only holds visible blocks", () => {
		expect(blocks().map((node) => node.type.name)).toEqual([
			"paragraph",
			"image",
			"paragraph",
			"paragraph",
		]);
	});

	test("unedited output is byte-identical", () => {
		expect(serializeDoc(docFromBaseline(baseline), baseline)).toBe(SOURCE);
	});

	test("deleting the first block keeps the frontmatter", () => {
		const output = serializeDoc(doc(blocks().slice(1)), baseline);
		expect(output.startsWith('---\ntitle: "Hoisted"\nreadTime: 4\n---\n')).toBe(
			true,
		);
		expect(output).not.toContain("Intro paragraph.");
		expect(output).toContain('import first from "./first.avif";');
	});

	test("deleting an image drops its import but re-emits the definition it hosted", () => {
		const output = serializeDoc(
			doc(blocks().filter((_, i) => i !== 1)),
			baseline,
		);
		expect(output).not.toContain("import first");
		expect(output.split("[docs]: https://example.org/docs").length).toBe(2);
		expect(output.indexOf("[docs]:")).toBeLessThan(
			output.indexOf("[reference][docs]"),
		);
	});

	test("an unreferenced definition stays with the block that hosts it", () => {
		const output = serializeDoc(
			doc(blocks().filter((_, i) => i !== 2)),
			baseline,
		);
		expect(output.split("[docs]: https://example.org/docs").length).toBe(2);
		expect(output).not.toContain("[reference][docs]");
	});

	test("a new image referencing a registered identifier gets its import", () => {
		const image = schema.nodes.image.create({
			name: "Image",
			attributes: [{ kind: "expression", name: "src", value: "second" }],
		});
		const declarations = {
			imports: new Map([
				...baseline.declarations.imports,
				["second", importStatement("second", "./second.avif")],
			]),
			definitions: baseline.declarations.definitions,
		};
		const output = serializeLineage(
			{
				doc: doc([...blocks(), image]),
				frontmatter: baseline.frontmatter!.raw,
				declarations,
			},
			baseline,
		).source;
		expect(output).toContain(
			'import second from "./second.avif";\n\n<Image src={second} />',
		);
		expect(output.split("import first").length).toBe(2);
	});

	test("editing the frontmatter leaves the body byte-identical", () => {
		const output = serializeLineage(
			{
				doc: docFromBaseline(baseline),
				frontmatter: 'title: "Hoisted"\nreadTime: 9',
				declarations: baseline.declarations,
			},
			baseline,
		).source;
		expect(output).toBe(SOURCE.replace("readTime: 4", "readTime: 9"));
	});

	test("an appended paragraph lands before the trailing newline", () => {
		const output = serializeDoc(
			doc([...blocks(), paragraph("Appended.")]),
			baseline,
		);
		expect(output.endsWith("Closing paragraph.\n\nAppended.\n")).toBe(true);
	});
});
