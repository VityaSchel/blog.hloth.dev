import { describe, expect, test } from "bun:test";
import "./dom";
import { schema } from "../src/mdx-doc/schema";
import { editorInputRules } from "../src/plugins/input-rules";
import { smartTypography } from "../src/plugins/smart-typography";
import { sourceText } from "../src/mdx-doc/glyphs";
import { typedState } from "./doc-fixture";

const typed = (text: string) =>
	typedState(
		schema.nodes.doc.create(null, schema.nodes.paragraph.create()),
		text,
		[editorInputRules(), smartTypography()],
	).doc;

describe("typing markdown shortcuts next to smart glyphs", () => {
	test("three backticks still open a code block", () => {
		expect(typed("```").firstChild!.type.name).toBe("codeBlock");
	});

	test("three dashes still make a thematic break", () => {
		expect(typed("---").firstChild!.type.name).toBe("thematicBreak");
	});

	test("inline code keeps the typed apostrophe and the text before it", () => {
		const paragraph = typed("a `it's`").firstChild!;
		expect(sourceText(paragraph)).toBe("a it's");
		const code = paragraph.child(1);
		expect(code.marks.map((mark) => mark.type.name)).toEqual(["code"]);
		expect(code.text).toBe("it's");
	});

	test("emphasis keeps the character before its opening star", () => {
		const paragraph = typed("x *em*").firstChild!;
		expect(paragraph.textContent).toBe("x em");
	});
});
