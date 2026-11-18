import { describe, expect, test } from "bun:test";
import "./dom";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import {
	titleDoc,
	titleSchema,
	titleState,
	titleString,
	toggleEmphasis,
} from "../src/header/title";
import { frontmatterDate, headerFields } from "../src/header/fields";
import { setFrontmatterField } from "../src/mdx-doc/frontmatter";
import { markActive } from "../src/commands";
import { attempt } from "./doc-fixture";

const raw = `title: "*Fixture* post for the editor"
excerpt: "A throwaway post."
category: "tutorial"
readTime: 3
banner: "./banner.avif"
bannerAlt: "A placeholder banner"
createdAt: "2026-01-01T00:00:00+00:00"`;

describe("title editing", () => {
	test("a leading emphasized run round-trips through the mini document", () => {
		const doc = titleDoc("*Fixture* post");
		expect(doc.childCount).toBe(2);
		expect(doc.child(0).marks[0].type.name).toBe("emphasis");
		expect(doc.child(0).text).toBe("Fixture");
		expect(titleString(titleDoc("Plain *mid* and *end*"))).toBe(
			"Plain *mid* and *end*",
		);
		expect(titleString(doc)).toBe("*Fixture* post");
		expect(titleString(titleDoc("Plain title"))).toBe("Plain title");
		expect(titleString(titleDoc(""))).toBe("");
	});

	test("emphasis toggles anywhere and typing *word* converts instantly", () => {
		const base = titleState("Fixture post", () => true);
		const selected = base.apply(
			base.tr.setSelection(TextSelection.create(base.doc, 8, 12)),
		);
		const { handled: toggled, state: next } = attempt(selected, toggleEmphasis);
		expect(toggled).toBe(true);
		expect(titleString(next.doc)).toBe("Fixture *post*");
		expect(markActive(next, titleSchema.marks.emphasis)).toBe(true);
		const typed = base.apply(base.tr.insertText("*x", base.doc.content.size));
		const view = new EditorView(document.createElement("div"), {
			state: typed,
		});
		const end = typed.doc.content.size;
		const handled = view.someProp("handleTextInput", (handler) =>
			handler(view, end, end, "*", () =>
				view.state.tr.insertText("*", end, end),
			),
		);
		expect(handled).toBe(true);
		expect(titleString(view.state.doc)).toBe("Fixture post*x*");
		view.destroy();
	});
});

describe("header fields", () => {
	test("typed fields are read from frontmatter and dates normalized", () => {
		expect(headerFields(raw)).toEqual({
			title: "*Fixture* post for the editor",
			excerpt: "A throwaway post.",
			category: "tutorial",
			readTime: 3,
			banner: "./banner.avif",
			bannerAlt: "A placeholder banner",
			createdAt: "2026-01-01T00:00:00.000Z",
			updatedAt: undefined,
		});
	});

	test("commits edit single lines and dates keep the corpus offset style", () => {
		const next = setFrontmatterField(
			setFrontmatterField(raw, "category", "project"),
			"updatedAt",
			frontmatterDate("2026-02-03T04:05:06.000Z"),
		);
		expect(next).toContain('category: "project"');
		expect(next).toContain('updatedAt: "2026-02-03T04:05:06+00:00"');
		expect(setFrontmatterField(next, "updatedAt", undefined)).not.toContain(
			"updatedAt",
		);
	});
});
