import { describe, expect, test } from "bun:test";
import type { Node as PmNode } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import {
	jsxAttributes,
	withAttribute,
	type JsxAttribute,
} from "../src/mdx-doc/attributes";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { textInput, textOf } from "../src/mdx-doc/text-attribute";
import { readText } from "../src/ui/inspector/fields/text-session";
import { namedAttribute } from "../src/ui/inspector/inspector-values";
import { byName, find, loaded } from "./doc-fixture";

const IMPORT = 'import a from "./a.avif";\n\n';
const image = (alt: string) => `${IMPORT}<Image src={a} ${alt} />\n`;
const LAYOUT = (literal: string) =>
	`${IMPORT}<Image\n\tsrc={a}\n\talt={\n\t\t${literal}\n\t}\n\tbackground\n\tforceAlt\n/>\n`;

const altOf = (doc: PmNode) =>
	namedAttribute(jsxAttributes(doc.nodeAt(find(doc, byName("image")))!), "alt");

const readAlt = (source: string) => textOf(altOf(loaded(source).doc));

const write = (
	source: string,
	steps: string[],
	origin?: (current: JsxAttribute | undefined) => JsxAttribute | undefined,
) => {
	const { baseline, doc } = loaded(source);
	const pos = find(doc, byName("image"));
	const start = altOf(doc);
	let next = doc;
	for (const text of steps) {
		const node = next.nodeAt(pos)!;
		const current = altOf(next);
		const input = textInput(text, {
			current,
			origin: origin ? origin(current) : start,
			required: true,
		});
		const attributes = withAttribute(jsxAttributes(node), "alt", input);
		next = new Transform(next).setNodeMarkup(pos, null, {
			...node.attrs,
			attributes,
		}).doc;
	}
	return serializeDoc(next, baseline);
};

describe("reading an alt", () => {
	test.each([
		['alt="plain"', "plain"],
		['alt={"Rough translation:\\n\\nline"}', "Rough translation:\n\nline"],
		["alt={'it\\'s\\nfine'}", "it's\nfine"],
		["alt={`Rough translation:\\nline`}", "Rough translation:\nline"],
	])("%s reads as its real text", (alt, text) => {
		expect(readAlt(image(alt))).toBe(text);
	});

	test("the multi-line layout reads as its real text", () => {
		expect(readAlt(LAYOUT('"one\\ntwo"'))).toBe("one\ntwo");
		expect(readAlt(LAYOUT("'it\\'s\\ntwo'"))).toBe("it's\ntwo");
	});

	test("an expression that is not a plain string is code", () => {
		expect(readAlt(image("alt={name}"))).toBeNull();
		expect(readAlt(image('alt={"a" + name}'))).toBeNull();
	});

	test("a code alt is shown read-only, as its source", () => {
		const code = altOf(loaded(image("alt={name}")).doc);
		expect(readText(code)).toEqual({ value: "name", code: true });
		const plain = altOf(loaded(image('alt={"x\\ny"}')).doc);
		expect(readText(plain)).toEqual({ value: "x\ny", code: false });
	});
});

describe("writing an alt", () => {
	test("a new line break writes a double-quoted expression", () => {
		expect(write(image('alt="x"'), ['one "two"\nthree\\four'])).toBe(
			image('alt={"one \\"two\\"\\nthree\\\\four"}'),
		);
	});

	test("a missing alt with a line break gets one", () => {
		expect(write(`${IMPORT}<Image src={a} />\n`, ["a\nb"])).toBe(
			image('alt={"a\\nb"}'),
		);
	});

	test("a line break writes an expression whether or not the caption is on", () => {
		expect(write(image('alt="x"'), ["x\ny"])).toBe(image('alt={"x\\ny"}'));
		expect(write(image('alt="x" background forceAlt'), ["x\ny"])).toBe(
			image('alt={"x\\ny"} background forceAlt'),
		);
	});

	test("a changed alt without a line break writes as today", () => {
		expect(write(image('alt="x"'), ["y"])).toBe(image('alt="y"'));
		expect(write(image('alt="x"'), ['say "y"'])).toBe(image("alt='say \"y\"'"));
	});

	test.each([
		image('alt="x"'),
		image('alt={"a\\nb"}'),
		image("alt={'it\\'s\\nb'}"),
		image("alt={`a\\nb`}"),
		LAYOUT('"Rough translation:\\n\\n“line”"'),
		LAYOUT("'Svelte\\'s \"hello\"\\nworld'"),
	])("an unchanged alt keeps its bytes: %j", (source) => {
		expect(write(source, [readAlt(source)!])).toBe(source);
	});

	test.each([
		['alt={"a\\nb"}', 'say "hi"\nnow', 'alt={"say \\"hi\\"\\nnow"}'],
		["alt={'a\\nb'}", 'it\'s "x"\nnow', "alt={'it\\'s \"x\"\\nnow'}"],
		["alt={`a\\nb`}", "a `b` ${c}\nd", "alt={`a \\`b\\` \\${c}\\nd`}"],
		['alt={"a\\nb"}', "no break", 'alt={"no break"}'],
	])("%s keeps its quote style", (alt, text, written) => {
		expect(write(image(alt), [text])).toBe(image(written));
	});

	test.each([
		['"one\\ntwo"', "three\nfour", '"three\\nfour"'],
		["'one\\ntwo'", "it's\nfour", "'it\\'s\\nfour'"],
	])(
		"the multi-line layout of %s keeps its tabs and lines",
		(from, text, to) => {
			expect(write(LAYOUT(from), [text])).toBe(LAYOUT(to));
		},
	);

	test("removing the last line break goes back to a plain alt", () => {
		const source = image('alt="x"');
		expect(write(source, ["x\ny", "xy"])).toBe(image('alt="xy"'));
		expect(write(source, ["x\ny", "x"])).toBe(source);
	});

	test("an alt that started as an expression stays one", () => {
		const source = image('alt={"x\\ny"}');
		expect(write(source, ["x y"])).toBe(image('alt={"x y"}'));
	});

	test("an empty alt keeps an expression's form", () => {
		expect(write(image('alt={"x\\ny"}'), [""])).toBe(image('alt={""}'));
		expect(write(image('alt="x"'), [""])).toBe(image('alt=""'));
	});

	test("an optional alt cleared is removed", () => {
		const current = altOf(loaded(image('alt={"x\\ny"}')).doc);
		expect(textInput("", { current, origin: current, required: false })).toBe(
			null,
		);
	});
});
