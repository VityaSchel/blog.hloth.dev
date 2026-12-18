import { describe, expect, test } from "bun:test";
import "./dom";
import {
	EditorState,
	NodeSelection,
	TextSelection,
	type Plugin,
} from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { keymap } from "prosemirror-keymap";
import { history, undo } from "prosemirror-history";
import type { Node as PmNode } from "prosemirror-model";
import { componentSpecs } from "blog.hloth.dev-shared/src/component-specs";
import { componentNodeName, schema } from "../src/mdx-doc/schema";
import { structuralKeys } from "../src/plugins/keys";
import { selectedByEscape } from "../src/plugins/node-typing";
import { selectionGuard } from "../src/plugins/selection-guard";
import { componentLock } from "../src/plugins/component-lock";
import { paragraph, typeText } from "./doc-fixture";
import { body, carouselPos, load, THREE } from "./carousel-fixture";

const plugins = (): Plugin[] => [
	componentLock(),
	selectionGuard(),
	history(),
	keymap(structuralKeys),
];

const mount = (doc: PmNode, at: number) =>
	new EditorView(document.createElement("div"), {
		state: EditorState.create({
			doc,
			selection: NodeSelection.create(doc, at),
			plugins: plugins(),
		}),
	});

const press = (view: EditorView, key: string, init: KeyboardEventInit = {}) => {
	const event = new KeyboardEvent("keydown", {
		key,
		cancelable: true,
		...init,
	});
	const early = view.someProp("handleDOMEvents", (handlers) =>
		handlers.keydown?.(view, event),
	);
	const late =
		early || view.someProp("handleKeyDown", (handle) => handle(view, event));
	return { handled: Boolean(early || late), prevented: event.defaultPrevented };
};

const blockSpecs = componentSpecs.filter(
	(spec) => schema.nodes[componentNodeName(spec.name)]?.isBlock,
);

const sandwich = (name: string) => {
	const type = schema.nodes[componentNodeName(name)];
	const node = type.createAndFill({ name, attributes: [] })!;
	return {
		node,
		doc: schema.nodes.doc.create(null, [
			paragraph("before"),
			node,
			paragraph("after"),
		]),
	};
};

const BEFORE = paragraph("before").nodeSize;

const caret = (view: EditorView) => {
	const { selection } = view.state;
	expect(selection).toBeInstanceOf(TextSelection);
	expect(selection.empty).toBe(true);
	return {
		text: selection.$from.parent.textContent,
		offset: selection.$from.parentOffset,
	};
};

describe("component.typeAfter", () => {
	for (const spec of blockSpecs)
		test(`a letter on a selected ${spec.name} types into a paragraph after it`, () => {
			const { node, doc } = sandwich(spec.name);
			const view = mount(doc, BEFORE);
			expect(press(view, "H", { shiftKey: true }).handled).toBe(true);
			typeText(view, "i");
			const after = view.state.doc;
			expect(after.childCount).toBe(4);
			expect(after.child(1).eq(node)).toBe(true);
			expect(after.child(2).textContent).toBe("Hi");
			expect(after.child(3).textContent).toBe("after");
			expect(caret(view)).toEqual({ text: "Hi", offset: 2 });
		});

	for (const spec of blockSpecs)
		test(`Space on a selected ${spec.name} changes nothing and keeps it selected`, () => {
			const { doc } = sandwich(spec.name);
			const view = mount(doc, BEFORE);
			expect(press(view, " ")).toEqual({ handled: true, prevented: true });
			expect(view.state.doc.eq(doc)).toBe(true);
			expect(view.state.selection).toBeInstanceOf(NodeSelection);
			expect(view.state.selection.from).toBe(BEFORE);
		});

	test.todo(
		"Space on a selected Video plays or pauses it (media.toggle, nodeviews/media-shield.ts, Phase E)",
		() => {},
	);

	test("one undo removes the typed paragraph", () => {
		const { doc } = sandwich("Image");
		const view = mount(doc, BEFORE);
		press(view, "x");
		press(view, "y");
		undo(view.state, view.dispatch);
		expect(view.state.doc.eq(doc)).toBe(true);
	});

	test("a letter on a carousel item types after the carousel, and the bytes say so", () => {
		const { baseline, state } = load(`${THREE}\nAfter.\n`);
		const item = carouselPos(state) + 1;
		const view = mount(state.doc, item);
		press(view, "x");
		expect(body(view.state, baseline)).toBe(`${THREE}\nx\n\nAfter.\n`);
	});

	test("shortcuts and named keys are left to their owners", () => {
		const { doc } = sandwich("Image");
		for (const [key, init] of [
			["c", { metaKey: true }],
			["z", { ctrlKey: true }],
			["ArrowDown", {}],
			["Shift", { shiftKey: true }],
		] as const) {
			const view = mount(doc, BEFORE);
			press(view, key, init);
			expect(view.state.doc.eq(doc)).toBe(true);
		}
	});

	test("an IME start moves the caret into a new paragraph and lets the browser compose", () => {
		const { doc } = sandwich("Image");
		const view = mount(doc, BEFORE);
		expect(press(view, "Process", { keyCode: 229 }).prevented).toBe(false);
		expect(view.state.doc.child(2).type).toBe(schema.nodes.paragraph);
		expect(caret(view)).toEqual({ text: "", offset: 0 });
	});

	test("inline atoms are excluded: typing after a footnote reference stays inline", () => {
		const reference = schema.nodes.footnoteReference.create({
			identifier: "1",
		});
		const doc = schema.nodes.doc.create(null, [
			schema.nodes.paragraph.create(null, [schema.text("a"), reference]),
		]);
		const view = mount(doc, 2);
		expect(press(view, "x").handled).toBe(false);
		typeText(view, "x");
		expect(view.state.doc.childCount).toBe(1);
		expect(view.state.doc.child(0).textContent).toBe("ax");
	});
});

describe("component.leave and carousel.selectParent", () => {
	test("Esc on a selected component puts the caret at the next textblock's start", () => {
		const { doc } = sandwich("Image");
		const view = mount(doc, BEFORE);
		expect(press(view, "Escape").handled).toBe(true);
		expect(caret(view)).toEqual({ text: "after", offset: 0 });
		expect(view.state.doc.eq(doc)).toBe(true);
	});

	test("Esc on a last component goes to the previous textblock's end", () => {
		const image = sandwich("Image").node;
		const doc = schema.nodes.doc.create(null, [paragraph("before"), image]);
		const view = mount(doc, BEFORE);
		press(view, "Escape");
		expect(caret(view)).toEqual({ text: "before", offset: 6 });
		expect(view.state.doc.eq(doc)).toBe(true);
	});

	test("Esc on a carousel item selects the whole carousel; the next Esc goes back to typing", () => {
		const { state } = load(`${THREE}\nAfter.\n`);
		const carousel = carouselPos(state);
		const view = mount(state.doc, carousel + 1);
		press(view, "Escape");
		const { selection } = view.state;
		expect(selection).toBeInstanceOf(NodeSelection);
		expect(selection.from).toBe(carousel);
		expect(selectedByEscape(view.state)).toBe(true);
		press(view, "Escape");
		expect(caret(view)).toEqual({ text: "After.", offset: 0 });
		expect(selectedByEscape(view.state)).toBe(false);
		expect(view.state.doc.eq(state.doc)).toBe(true);
	});
});
