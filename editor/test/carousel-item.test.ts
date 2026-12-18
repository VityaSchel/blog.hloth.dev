import { describe, expect, test } from "bun:test";
import "./dom";
import { history, undo } from "prosemirror-history";
import { EditorState, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { draftModule } from "./field-draft-fixture";
import { alts, body, carouselPos, load } from "./carousel-fixture";
import { albumAt, itemPositions } from "../src/media/carousel";
import { itemRows, moveAt, rowLabel } from "../src/ui/content/carousel-list";
import { withAttribute, jsxAttributes } from "../src/mdx-doc/attributes";

const { itemActions, itemAlt } =
	await import("../src/ui/content/carousel-item");

const TWO =
	'<Carousel>\n\t<Image src={one} alt="First slide" />\n\t<Image src={one} alt="Second slide" />\n</Carousel>\n';

const itemView = (index = 0, source = TWO) => {
	const loaded = load(source);
	const host = {
		state: EditorState.create({
			doc: loaded.state.doc,
			plugins: [history()],
		}),
		dispatch(tr: Transaction) {
			host.state = host.state.apply(tr);
		},
		focus() {},
	};
	const view = host as unknown as EditorView;
	const carousel = () => albumAt(host.state.doc, carouselPos(host.state));
	const pos = itemPositions(carousel()!)[index];
	const writer = itemAlt(view, pos, index);
	const root = document.createElement("div");
	const field = root.appendChild(document.createElement("textarea"));
	document.body.append(root);
	const actions = itemActions(view, () => ({
		carousel: carousel(),
		index,
		root,
	}));
	const draft = draftModule.createFieldDraft({
		read: () => alts(host.state)[index] ?? "",
		commit: (value, target) => writer.commit(value, target),
		history: () => host,
	});
	field.addEventListener("focus", () => draft.focus());
	field.addEventListener("blur", () => draft.blur());
	field.focus();
	const text = () => body(host.state, loaded.baseline);
	return { host, pos, writer, actions, draft, text };
};

describe("carousel item view: the alt draft follows its own item", () => {
	test("Move out, then the field's flush, leaves item 2's alt alone", () => {
		const { actions, draft, text } = itemView();
		actions.moveOut();
		draft.dispose();
		expect(text()).toBe(
			'<Carousel>\n\t<Image src={one} alt="Second slide" />\n</Carousel>\n\n<Image src={one} alt="First slide" />\n',
		);
	});

	test("a typed alt is committed to item 1 before it moves out", () => {
		const { actions, draft, text } = itemView();
		draft.input("First slide, edited");
		actions.moveOut();
		draft.dispose();
		expect(text()).toContain('alt="Second slide" />\n</Carousel>');
		expect(text()).toContain('<Image src={one} alt="First slide, edited" />');
	});

	test("Remove, then the field's flush, leaves item 2's alt alone", () => {
		const { host, actions, draft } = itemView();
		draft.input("First slide, edited");
		actions.remove();
		draft.dispose();
		expect(alts(host.state)).toEqual(["Second slide"]);
	});

	test("a reorder detaches the view, so a late commit writes nothing", () => {
		const { host, writer } = itemView();
		const carousel = albumAt(host.state.doc, carouselPos(host.state))!;
		host.dispatch(moveAt(host.state, carousel, 0, 1)!);
		expect(writer.commit("First slide")).toBe(false);
		expect(alts(host.state)).toEqual(["Second slide", "First slide"]);
	});

	test("an in-place edit of the item keeps the view attached", () => {
		const { host, pos, writer } = itemView(1);
		const node = host.state.doc.nodeAt(pos)!;
		const attributes = withAttribute(jsxAttributes(node), "title", {
			kind: "string",
			value: "Two",
		});
		host.dispatch(
			host.state.tr.setNodeMarkup(pos, undefined, {
				...node.attrs,
				attributes,
			}),
		);
		expect(writer.commit("Second, edited")).toBe(true);
		expect(alts(host.state)).toEqual(["First slide", "Second, edited"]);
	});
});

const LINES =
	'<Carousel>\n\t<Image src={one} alt="Plain" background forceAlt />\n\t<Image\n\t\tsrc={one}\n\t\talt={\n\t\t\t\'Svelte\\\'s "hello"\\nworld\'\n\t\t}\n\t/>\n</Carousel>\n';

describe("carousel item view: an alt with line breaks", () => {
	test("the list reads the real text and its label is one line", () => {
		const { host } = itemView(0, LINES);
		const rows = itemRows(albumAt(host.state.doc, carouselPos(host.state))!);
		expect(rows[1].alt).toBe('Svelte\'s "hello"\nworld');
		expect(rowLabel(rows[1], 2)).toEndWith('alt: Svelte\'s "hello" world');
	});

	test("a plain alt gets a line break, then loses it, in one session", () => {
		const { writer, text } = itemView(0, LINES);
		writer.open();
		writer.commit("Plain\nsecond");
		expect(text()).toContain('alt={"Plain\\nsecond"} background forceAlt');
		writer.commit("Plain second");
		writer.close();
		expect(text()).toContain('alt="Plain second" background forceAlt');
	});

	test("a single-quoted layout keeps its quotes and tabs; ⌘Z restores it", () => {
		const { host, writer, text } = itemView(1, LINES);
		writer.open();
		writer.commit('It\'s "new"\nworld');
		writer.close();
		expect(text()).toBe(
			LINES.replace("'Svelte\\'s \"hello\"", "'It\\'s \"new\""),
		);
		undo(host.state, host.dispatch);
		expect(text()).toBe(LINES);
	});
});
