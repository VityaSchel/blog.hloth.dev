import { describe, expect, test } from "bun:test";
import "./dom";
import { schema } from "../src/mdx-doc/schema";
import { currentStyle, textStyles } from "../src/chrome/styles";
import { relativeRect, unionRect } from "../src/chrome/geometry";
import { editorInputRules } from "../src/plugins/input-rules";
import { editorPlugins } from "../src/setup";
import {
	caretState,
	figureDoc,
	paragraph,
	run,
	typedState,
} from "./doc-fixture";

const stateAt = (pos: number) => caretState(figureDoc(), pos);

describe("text styles", () => {
	test("all six heading levels and the block styles are listed with icons", () => {
		expect(textStyles.map((style) => style.key)).toEqual([
			"paragraph",
			"heading1",
			"heading2",
			"heading3",
			"heading4",
			"heading5",
			"heading6",
			"bulletList",
			"orderedList",
			"blockquote",
			"codeBlock",
		]);
		const state = run(stateAt(2), textStyles[4].command);
		expect(state.doc.child(0).type.name).toBe("heading");
		expect(state.doc.child(0).attrs.depth).toBe(4);
		expect(currentStyle(state).key).toBe("heading4");
		expect(currentStyle(run(state, textStyles[0].command)).key).toBe(
			"paragraph",
		);
	});

	test("paragraph style lifts list items and quotes back out", () => {
		const listed = run(stateAt(2), textStyles[7].command);
		expect(listed.doc.child(0).type.name).toBe("list");
		expect(currentStyle(listed).key).toBe("bulletList");
		const lifted = run(listed, textStyles[0].command);
		expect(lifted.doc.child(0).type.name).toBe("paragraph");
	});
});

describe("input rules", () => {
	const typing = (text: string) =>
		typedState(schema.nodes.doc.create(null, [paragraph("")]), text, [
			editorInputRules(),
		]).doc;

	test("markdown shortcuts turn into headings, lists, quotes, code and rules", () => {
		expect(typing("### ").child(0).attrs.depth).toBe(3);
		expect(typing("- ").child(0).type.name).toBe("list");
		expect(typing("2. ").child(0).attrs).toMatchObject({
			ordered: true,
			start: 2,
		});
		expect(typing("> ").child(0).type.name).toBe("blockquote");
		expect(typing("```").child(0).type.name).toBe("codeBlock");
		expect(typing("---").child(0).type.name).toBe("thematicBreak");
	});
});

describe("geometry", () => {
	test("rects are made frame-relative and unioned", () => {
		const frame = { left: 100, top: 50, right: 900, bottom: 1000 };
		const rect = relativeRect(
			{ left: 150, top: 80, right: 200, bottom: 100 },
			frame,
		);
		expect(rect).toEqual({ left: 50, top: 30, right: 100, bottom: 50 });
		expect(
			unionRect(rect, { left: 20, top: 60, right: 60, bottom: 70 }),
		).toEqual({ left: 20, top: 30, right: 100, bottom: 70 });
	});
});

describe("editor plugins", () => {
	test("the plugin set builds without a DOM view", () => {
		expect(editorPlugins().length).toBeGreaterThan(8);
	});
});
