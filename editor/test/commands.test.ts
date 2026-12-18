import { describe, expect, test } from "bun:test";
import { EditorState, TextSelection } from "prosemirror-state";
import type { Command } from "prosemirror-state";
import { parseMdx } from "../src/mdx-doc/processor";
import { inlineCommands, insertTable, setLink } from "../src/commands";
import { setInlineStyle } from "../src/chrome/inline-styles";
import { convertTo } from "../src/chrome/convert";
import { component } from "../src/chrome/insert-components";
import { insertEmoji } from "../src/chrome/component-commands";
import { insertAssetAt } from "../src/insert";
import { docOf, markdownOf, run } from "./doc-fixture";
import {
	componentSpec,
	componentSpecs,
} from "blog.hloth.dev-shared/src/component-specs";

const apply = (source: string, command: Command, selectAll = true): string => {
	let state = EditorState.create({ doc: docOf(source) });
	if (selectAll)
		state = state.apply(
			state.tr.setSelection(
				TextSelection.create(state.doc, 1, state.doc.content.size - 1),
			),
		);
	return markdownOf(run(state, command).doc);
};

describe("inline formatting produces markdown", () => {
	test("bold", () => {
		expect(apply("hello\n", inlineCommands.strong)).toBe("**hello**");
	});
	test("italic", () => {
		expect(apply("hello\n", inlineCommands.emphasis)).toBe("_hello_");
	});
	test("strikethrough", () => {
		expect(apply("hello\n", inlineCommands.strikethrough)).toBe("~~hello~~");
	});
	test("inline code", () => {
		expect(apply("hello\n", setInlineStyle("code"))).toBe("`hello`");
	});
	test("highlight uses the blog's own mark element", () => {
		expect(apply("hello\n", setInlineStyle("mark"))).toBe("<mark>hello</mark>");
	});
	test("key caps use kbd", () => {
		expect(apply("hello\n", setInlineStyle("kbd"))).toBe("<kbd>hello</kbd>");
	});
	test("link", () => {
		expect(apply("hello\n", setLink("https://example.org"))).toBe(
			"[hello](https://example.org)",
		);
	});
});

describe("block conversion produces markdown", () => {
	test("heading", () => {
		expect(apply("hello\n", convertTo({ kind: "heading", depth: 2 }))).toBe(
			"## hello",
		);
	});
	test("blockquote", () => {
		expect(apply("hello\n", convertTo({ kind: "quote" }))).toBe("> hello");
	});
	test("bullet list", () => {
		expect(apply("hello\n", convertTo({ kind: "list", ordered: false }))).toBe(
			"- hello",
		);
	});
	test("ordered list", () => {
		expect(apply("hello\n", convertTo({ kind: "list", ordered: true }))).toBe(
			"1. hello",
		);
	});
	test("code block", () => {
		expect(apply("hello\n", convertTo({ kind: "code" }))).toBe(
			"```\nhello\n```",
		);
	});
	test("heading back to paragraph", () => {
		expect(apply("## hello\n", convertTo({ kind: "paragraph" }))).toBe("hello");
	});
	test("table", () => {
		expect(apply("hello\n", insertTable)).toContain("| ");
	});
	test("table is 3x3 with the caret in the first header cell", () => {
		const state = run(EditorState.create({ doc: docOf("\n") }), insertTable);
		const { $from } = state.selection;
		expect($from.parent.type.name).toBe("tableCell");
		expect($from.parent.attrs.header).toBe(true);
		expect($from.index(-1)).toBe(0);
		expect(markdownOf(state.doc).split("\n")).toHaveLength(4);
	});
});

describe("component insertion produces valid MDX", () => {
	const insert = (name: string) => {
		const spec = componentSpec(name);
		if (!spec) throw new Error(`missing spec for ${name}`);
		const command: Command =
			name === "Emoji"
				? insertEmoji("1f600")
				: name === "Image" || name === "Video"
					? insertAssetAt(spec, ["asset"], 1)
					: (state, dispatch) =>
							dispatch ? (component(name)(state, dispatch), true) : false;
		return apply("hello\n", command, false);
	};

	test("Callout keeps a slot for prose", () => {
		expect(insert("Callout")).toContain("<Callout>");
		expect(() => parseMdx(insert("Callout"))).not.toThrow();
	});

	test("Emoji is inserted self-closing", () => {
		expect(insert("Emoji")).toContain("<Emoji");
	});

	test("RichLink carries its required url prop", () => {
		expect(insert("RichLink")).toContain('url=""');
	});

	test("every component in the manifest round-trips", () => {
		for (const { name } of componentSpecs)
			expect(() => parseMdx(insert(name))).not.toThrow();
	});
});
