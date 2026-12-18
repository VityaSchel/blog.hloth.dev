import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState } from "prosemirror-state";
import type { Command } from "prosemirror-state";
import { linkInSelection, setLink } from "../src/commands";
import { EditorView } from "prosemirror-view";
import {
	documentSections,
	headingIds,
	matchSections,
	sectionForLink,
	sectionLabel,
	sectionSlug,
} from "../src/chrome/sections";
import { caretState, docOf, markdownOf, run } from "./doc-fixture";

const SOURCE = [
	"# Title here",
	"Intro with a footnote.[^1]",
	"## Headings",
	"### Headings",
	"## Déjà vu & `code`!",
	"## <Attachments>test</Attachments>",
	"> ## Quoted heading",
	"[^1]: Note.",
	"",
].join("\n\n");

const mount = (source: string) =>
	new EditorView(document.createElement("div"), {
		state: EditorState.create({
			doc: docOf(source),
			plugins: [headingIds()],
		}),
	});

describe("document sections", () => {
	const sections = documentSections(docOf(SOURCE));

	test("slugs follow github-slugger order and deduplication like rehype-slug", () => {
		expect(sections.map((section) => section.slug)).toEqual([
			"title-here",
			"headings",
			"headings-1",
			"déjà-vu--code",
			"test",
			"quoted-heading",
		]);
		expect(sections.map((section) => section.depth)).toEqual([
			1, 2, 3, 2, 2, 2,
		]);
		expect(sections[4].line).toBe(true);
	});

	test("repeated heading texts are told apart by their parent section", () => {
		expect(
			sections.map((section) => sectionLabel(section, sections).context),
		).toEqual([null, "Title here", "Headings", null, null, null]);
		expect(sectionLabel(sections[3], sections).text).toBe("Déjà vu & code!");
	});

	test("links resolve to sections by fragment", () => {
		expect(sectionSlug("#headings-1")).toBe("headings-1");
		expect(sectionSlug("https://example.com/#headings")).toBeNull();
		expect(sectionSlug("#d%C3%A9j%C3%A0-vu--code")).toBe("déjà-vu--code");
		expect(sectionForLink(sections, "#headings-1")?.text).toBe("Headings");
		expect(sectionForLink(sections, "#missing")).toBeUndefined();
		expect(sectionForLink(sections, undefined)).toBeUndefined();
	});

	test("the picker filters by slug or text and ignores full URLs", () => {
		expect(matchSections(sections, "#quot").map((s) => s.slug)).toEqual([
			"quoted-heading",
		]);
		expect(matchSections(sections, "title").map((s) => s.slug)).toEqual([
			"title-here",
		]);
		expect(matchSections(sections, "https://x.dev")).toHaveLength(6);
		expect(matchSections(sections, "")).toHaveLength(6);
	});
});

describe("heading ids in the editor", () => {
	test("headings carry their page ids and never an anchor link", () => {
		const view = mount(SOURCE);
		const headings = Array.from(
			view.dom.querySelectorAll("h1, h2, h3, h4, h5, h6"),
		).filter((heading) => !heading.closest("section"));
		expect(headings.map((heading) => heading.id)).toEqual([
			"title-here",
			"headings",
			"headings-1",
			"déjà-vu--code",
			"test",
			"quoted-heading",
		]);
		expect(
			headings.filter((heading) => heading.querySelector("a")),
		).toHaveLength(0);
		expect(headings.map((heading) => heading.textContent)).toEqual([
			"Title here",
			"Headings",
			"Headings",
			"Déjà vu & code!",
			"",
			"Quoted heading",
		]);
		view.destroy();
	});

	test("ids follow edits", () => {
		const view = mount("## One\n\n## Two\n");
		view.dispatch(view.state.tr.insertText("Two", 1, 4));
		expect(
			Array.from(view.dom.querySelectorAll("h2")).map((h) => h.id),
		).toEqual(["two", "two-1"]);
		view.destroy();
	});
});

const linked = (source: string, from: number, to: number, command: Command) => {
	const state = run(caretState(docOf(source), from, to), command);
	return { state, source: markdownOf(state.doc) };
};

describe("section links", () => {
	test("a selection links to a section by its slug", () => {
		const { state, source } = linked(
			"## Déjà vu\n\nsee this\n",
			14,
			18,
			setLink("#déjà-vu"),
		);
		expect(source).toBe("## Déjà vu\n\nsee [this](#déjà-vu)");
		expect(linkInSelection(state)).toBe("#déjà-vu");
	});

	test("a caret inside a link edits the whole link and only that link", () => {
		const { source } = linked("[one](#a) and [two](#b)\n", 3, 3, setLink("#c"));
		expect(source).toBe("[one](#c) and [two](#b)");
		expect(linked("plain text\n", 3, 3, setLink("#c")).source).toBe(
			"plain text",
		);
	});
});
