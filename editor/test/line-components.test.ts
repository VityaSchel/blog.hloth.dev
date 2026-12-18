import { describe, expect, test } from "bun:test";
import { childrenOf } from "../src/mdx-doc/to-mdast";
import { createBaseline, serializeDoc } from "../src/mdx-doc/serialize";
import {
	callout,
	edited,
	loaded,
	paragraph,
	replaceAt,
	withChildren,
} from "./doc-fixture";

const HEADING = `Intro.\n\n## <Attachments>test</Attachments>\n\nOutro.\n`;
const LINE = `<Callout icon="a">*Keep* this.</Callout>\n`;
const NESTED = `<Callout icon="a">\n\t<Callout icon="b">inner</Callout>\n</Callout>\n`;

describe("one-line components are block nodes", () => {
	test("a paragraph or heading holding only a component becomes the component", () => {
		const { doc } = loaded(HEADING);
		const attachments = doc.child(1);
		expect(attachments.type.name).toBe("attachments");
		expect(attachments.attrs.oneLine).toBe(2);
		expect(attachments.child(0).type.name).toBe("paragraph");
		expect(attachments.textContent).toBe("test");
		expect(loaded(LINE).doc.child(0).type.name).toBe("callout");
	});

	test("an unedited one-line component round trips byte-identical", () => {
		for (const source of [HEADING, LINE, NESTED]) {
			const { baseline, doc } = loaded(source);
			expect(serializeDoc(doc, baseline)).toBe(source);
		}
	});

	test("an edited one-line component stays on one line", () => {
		expect(edited(HEADING, [1], withChildren([paragraph("best")]))).toBe(
			`Intro.\n\n## <Attachments>best</Attachments>\n\nOutro.\n`,
		);
		expect(edited(NESTED, [0, 0], withChildren([paragraph("x")]))).toBe(
			`<Callout icon="a">\n\t<Callout icon="b">x</Callout>\n</Callout>\n`,
		);
	});

	test("an attribute edit keeps the untouched inner source", () => {
		expect(
			edited(LINE, [0], (node) =>
				node.type.create(
					{
						...node.attrs,
						attributes: [{ kind: "string", name: "icon", value: "b" }],
					},
					node.content,
				),
			),
		).toBe(`<Callout icon="b">*Keep* this.</Callout>\n`);
	});

	test("more than one paragraph takes the canonical multi-line form", () => {
		expect(
			edited(HEADING, [1], (node) =>
				withChildren([...childrenOf(node), paragraph("new")])(node),
			),
		).toBe(
			`Intro.\n\n<Attachments>\n\ttest\n\n\tnew\n</Attachments>\n\nOutro.\n`,
		);
		expect(
			edited(NESTED, [0, 0], withChildren([paragraph("x"), paragraph("y")])),
		).toBe(
			`<Callout icon="a">\n\t<Callout icon="b">\n\t\tx\n\n\t\ty\n\t</Callout>\n</Callout>\n`,
		);
	});

	test("a split at the start of the slot goes multi-line without blank lines", () => {
		expect(
			edited(HEADING, [1], (node) =>
				withChildren([paragraph(), ...childrenOf(node)])(node),
			),
		).toBe(`Intro.\n\n<Attachments>\n\ttest\n</Attachments>\n\nOutro.\n`);
	});

	test("undo after a multi-line save restores the original bytes", () => {
		const original = loaded(HEADING);
		const expanded = edited(HEADING, [1], (node) =>
			withChildren([...childrenOf(node), paragraph("new")])(node),
		);
		expect(serializeDoc(original.doc, createBaseline(expanded))).toBe(HEADING);
	});

	test("genuinely inline elements stay marks", () => {
		const { doc } = loaded(
			`<kbd>K</kbd>\n\nSee <Callout icon="a">x</Callout> here.\n\n<Emoji icon="a" />\n`,
		);
		expect(childrenOf(doc).map((node) => node.type.name)).toEqual([
			"paragraph",
			"paragraph",
			"paragraph",
		]);
		expect(doc.child(0).child(0).marks[0].attrs.name).toBe("kbd");
		expect(doc.child(1).child(1).marks[0].attrs.name).toBe("Callout");
		expect(doc.child(2).child(0).type.name).toBe("emoji");
	});

	test("a new component is written in the multi-line form", () => {
		const { baseline, doc } = loaded(`Text.\n`);
		const block = callout(paragraph("hi"));
		expect(
			serializeDoc(doc.type.create(null, [doc.child(0), block]), baseline),
		).toBe(`Text.\n\n<Callout>\n\thi\n</Callout>\n`);
	});
});

describe("blank paragraphs inside a component", () => {
	test("are never written as blank lines", () => {
		const source = `<Callout icon="a">\n\tOne.\n</Callout>\n`;
		expect(
			edited(source, [0], (node) =>
				withChildren([...childrenOf(node), paragraph()])(node),
			),
		).toBe(source);
		expect(
			edited(source, [0], (node) =>
				withChildren([paragraph(), paragraph("Two.")])(node),
			),
		).toBe(`<Callout icon="a">\n\tTwo.\n</Callout>\n`);
	});

	test("a second save after a split stays canonical", () => {
		const first = edited(HEADING, [1], (node) =>
			withChildren([paragraph(), ...childrenOf(node)])(node),
		);
		const { doc } = loaded(HEADING);
		const next = replaceAt(doc, [1], (node) =>
			withChildren([paragraph(), paragraph("newtest")])(node),
		);
		expect(serializeDoc(next, createBaseline(first))).toBe(
			`Intro.\n\n<Attachments>\n\tnewtest\n</Attachments>\n\nOutro.\n`,
		);
	});
});
