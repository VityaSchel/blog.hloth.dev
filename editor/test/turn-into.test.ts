import { describe, expect, test } from "bun:test";
import { EditorState, TextSelection } from "prosemirror-state";
import { currentStyle, styleByKey } from "../src/chrome/styles";
import { styleKeyAt } from "../src/chrome/convert";
import { docOf, find, markdownOf, run } from "./doc-fixture";

const stateOf = (source: string, text?: string, selectAll = false) => {
	const doc = docOf(source);
	const at = text
		? find(doc, (node) => node.isTextblock && node.textContent.includes(text))
		: 0;
	const selection = selectAll
		? TextSelection.create(doc, 1, doc.content.size - 1)
		: TextSelection.near(doc.resolve(at + 1));
	return EditorState.create({ doc, selection });
};

const pick = (state: EditorState, key: string) =>
	run(state, styleByKey(key).command);

describe("turn into converts instead of nesting", () => {
	test("paragraph → code → quote → paragraph → heading → list → paragraph", () => {
		const steps: [string, string][] = [
			["codeBlock", "```\nhello\n```"],
			["blockquote", "> hello"],
			["paragraph", "hello"],
			["heading2", "## hello"],
			["bulletList", "- hello"],
			["paragraph", "hello"],
		];
		let state = stateOf("hello\n");
		for (const [key, expected] of steps) {
			state = pick(state, key);
			expect({ key, file: markdownOf(state.doc) }).toEqual({
				key,
				file: expected,
			});
			expect(currentStyle(state).key).toBe(key);
		}
	});

	test("code lines become paragraphs inside the new quote, never code in a quote", () => {
		const state = pick(stateOf("```js\na\nb\n```\n"), "blockquote");
		expect(markdownOf(state.doc)).toBe("> a\n>\n> b");
		expect(currentStyle(state).key).toBe("blockquote");
	});

	test("a plain quote converts as one block and round trips with code", () => {
		const quoted = pick(stateOf("```\na\nb\n```\n"), "blockquote");
		expect(markdownOf(quoted.doc)).toBe("> a\n>\n> b");
		const code = pick(quoted, "codeBlock");
		expect(markdownOf(code.doc)).toBe("```\na\nb\n```");
		expect(currentStyle(code).key).toBe("codeBlock");
		expect(markdownOf(pick(quoted, "paragraph").doc)).toBe("a\n\nb");
		expect(
			markdownOf(pick(stateOf("> ## T\n>\n> a\n", "a"), "paragraph").doc),
		).toBe("> ## T\n\na");
	});

	test("paragraphs become code lines with marks stripped", () => {
		const state = pick(
			stateOf("**bold** and _it_ `x`\n\nsecond\n", undefined, true),
			"codeBlock",
		);
		expect(markdownOf(state.doc)).toBe("```\nbold and it x\nsecond\n```");
	});

	test("quote toggles: quoted paragraphs, headings and items lift out", () => {
		expect(markdownOf(pick(stateOf("> a\n"), "blockquote").doc)).toBe("a");
		const heading = pick(
			stateOf("> intro\n>\n> ### Title\n", "Title"),
			"blockquote",
		);
		expect(markdownOf(heading.doc)).toBe("> intro\n\n### Title");
		expect(currentStyle(heading).key).toBe("heading3");
		const item = pick(stateOf("> intro\n>\n> - a\n", "a"), "blockquote");
		expect(markdownOf(item.doc)).toBe("> intro\n\n- a");
		expect(currentStyle(item).key).toBe("bulletList");
	});

	test("a paragraph in a callout inside a quote keeps its callout in place", () => {
		const source = '> <Callout icon="smarty">\n>   note\n> </Callout>\n';
		const coded = pick(stateOf(source, "note"), "codeBlock");
		expect(markdownOf(coded.doc)).toMatch(
			/^> <Callout icon="smarty">\n>(\s+)```\n>\1note\n>\1```\n> <\/Callout>$/,
		);
		expect(currentStyle(coded).key).toBe("codeBlock");
	});

	test("a selection from a quote into the next paragraph never leaves code in the quote", () => {
		const state = stateOf("> a\n>\n> b\n\nc\n");
		const textAt = (text: string) =>
			find(state.doc, (node) => node.isText && node.text === text);
		const spanning = state.apply(
			state.tr.setSelection(
				TextSelection.create(state.doc, textAt("b"), textAt("c") + 1),
			),
		);
		expect(markdownOf(pick(spanning, "codeBlock").doc)).toBe(
			"> a\n\n```\nb\nc\n```",
		);
	});

	test("blocks inside a quote convert in place", () => {
		const source = "> intro\n>\n> ## Title\n";
		expect(currentStyle(stateOf(source, "Title")).key).toBe("heading2");
		expect(markdownOf(pick(stateOf(source, "Title"), "heading3").doc)).toBe(
			"> intro\n>\n> ### Title",
		);
		expect(
			markdownOf(pick(stateOf("> ```\n> x\n> ```\n"), "paragraph").doc),
		).toBe("> x");
	});

	test("a code block inside a quote reports code and lifts out on Quote", () => {
		const state = stateOf("> ```\n> x\n> ```\n");
		expect(currentStyle(state).key).toBe("codeBlock");
		const lifted = pick(state, "blockquote");
		expect(markdownOf(lifted.doc)).toBe("```\nx\n```");
		expect(currentStyle(lifted).key).toBe("codeBlock");
	});

	test("lists toggle type and lift out on the same type", () => {
		const numbered = pick(stateOf("- a\n- b\n"), "orderedList");
		expect(markdownOf(numbered.doc)).toBe("1. a\n2. b");
		expect(currentStyle(numbered).key).toBe("orderedList");
		expect(markdownOf(pick(numbered, "orderedList").doc)).toBe("a\n\n1. b");
		expect(
			markdownOf(pick(stateOf("- a\n  - b\n", "b"), "paragraph").doc),
		).toBe("- a\n\nb");
	});

	test("list items turn into quotes and code by leaving the list", () => {
		expect(markdownOf(pick(stateOf("- a\n", "a"), "blockquote").doc)).toBe(
			"> a",
		);
		expect(markdownOf(pick(stateOf("- a\n", "a"), "codeBlock").doc)).toBe(
			"```\na\n```",
		);
	});

	test("the block menu reads the same key as the toolbar", () => {
		const state = stateOf("> quoted\n\n- item\n\n```\ncode\n```\n");
		const keys: string[] = [];
		state.doc.forEach((_node, offset) =>
			keys.push(styleKeyAt(state.doc, offset)),
		);
		expect(keys).toEqual(["blockquote", "bulletList", "codeBlock"]);
	});

	test("code never lands inside a quote through the menu", () => {
		const source = "> intro\n>\n> ### Ordered\n>\n> - item\n";
		const heading = pick(stateOf(source, "Ordered"), "codeBlock");
		expect(markdownOf(heading.doc)).toBe(
			"> intro\n\n```\nOrdered\n```\n\n> - item",
		);
		const item = pick(stateOf(source, "item"), "codeBlock");
		expect(markdownOf(item.doc)).toBe(
			"> intro\n>\n> ### Ordered\n\n```\nitem\n```",
		);
	});

	test("bullet to numbered writes 1. with no start attribute in the editor", () => {
		const state = pick(stateOf("- one\n"), "orderedList");
		expect(markdownOf(state.doc)).toBe("1. one");
	});
});
