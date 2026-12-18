import { describe, expect, test } from "bun:test";
import type { Node as PmNode } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { loaded, textPos, typeAfter } from "./doc-fixture";

const deleteAfter = (doc: PmNode, needle: string, count: number) => {
	const at = textPos(doc, needle) + needle.length;
	return new Transform(doc).delete(at, at + count).doc;
};

const edited = (source: string, edit: (doc: PmNode) => PmNode) => {
	const { baseline, doc } = loaded(source);
	return serializeDoc(edit(doc), baseline);
};

describe("a text-only edit rewrites only the changed characters", () => {
	test.each([
		[`<Callout icon="shock">_one_ echo *two*</Callout>\n`, "ec"],
		[`_one_ echo *two* and __three__ **four**\n`, "ec"],
		[`<Callout icon="shock">snake_case and 2*3 hotel</Callout>\n`, "ho"],
		[`snake_case and 2*3 hotel\n`, "ho"],
		[`## <Attachments>test</Attachments>\n`, "te"],
		[
			`<Callout icon="smarty">\n\tThrtant *information*.\n\tsecond line\n</Callout>\n`,
			"sec",
		],
		[`Some \\_escaped\\_ text\n`, "esc"],
	])("%p", (source, needle) => {
		const next = edited(source, (doc) => typeAfter(doc, needle, "Z"));
		const at = source.lastIndexOf(needle) + needle.length;
		expect(next).toBe(`${source.slice(0, at)}Z${source.slice(at)}`);
	});

	test("typed markup characters are escaped", () => {
		expect(
			edited(`Plain text\n`, (doc) => typeAfter(doc, "Plain", " *a*")),
		).toBe(`Plain \\*a\\* text\n`);
	});

	test("a list marker typed at the start escapes only the marker", () => {
		expect(edited(`Plain text\n`, (doc) => typeAfter(doc, "", "- "))).toBe(
			`\\- Plain text\n`,
		);
	});

	test("a deletion keeps the other markers", () => {
		expect(
			edited(`_one_ echo *two*\n`, (doc) => deleteAfter(doc, "ec", 1)),
		).toBe(`_one_ eco *two*\n`);
	});

	test.each([
		["Some *star* a\\. array[0] here\n", "array["],
		["- Item *star* a\\. array[0] here\n", "array["],
		["> Quote *star* a\\. odd [x] text\n", "odd ["],
	])(
		"a deletion inside literal brackets removes only that character",
		(source, needle) => {
			const at = source.indexOf(needle) + needle.length;
			expect(edited(source, (doc) => deleteAfter(doc, needle, 1))).toBe(
				`${source.slice(0, at)}${source.slice(at + 1)}`,
			);
		},
	);

	test("typing inside emphasis stays inside the source markers", () => {
		expect(edited(`*a*a and _b_\n`, (doc) => typeAfter(doc, "a", "a"))).toBe(
			`*aa*a and _b_\n`,
		);
	});
});

describe("a space typed at the end of a block is plain once text follows it", () => {
	const savedPerKey = (source: string, needle: string, text: string) =>
		[...text].reduce(
			(file, char, index) =>
				edited(file, (doc) =>
					typeAfter(doc, needle + text.slice(0, index), char),
				),
			source,
		);

	test.each([
		["It is space.\n", "space."],
		["It is *space*.\n", "."],
		["# A heading\n", "heading"],
		["- item one\n", "one"],
		["> a quote\n", "quote"],
		[`<Callout icon="shock">a callout</Callout>\n`, "callout"],
	])("%p", (source, needle) => {
		const at = source.lastIndexOf(needle) + needle.length;
		expect(savedPerKey(source, needle, " pk")).toBe(
			`${source.slice(0, at)} pk${source.slice(at)}`,
		);
	});

	test("a reference kept for a trailing space is kept while the space trails", () => {
		expect(savedPerKey("It is space.\n", "space.", " ")).toBe(
			"It is space.&#x20;\n",
		);
	});

	test("a reference that keeps a leading space stays", () => {
		expect(savedPerKey("&#x20;lead\n", " ", "X")).toBe("&#x20;Xlead\n");
	});
});
