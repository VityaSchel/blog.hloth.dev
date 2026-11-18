import { describe, expect, test } from "bun:test";
import "./dom";
import { history } from "prosemirror-history";
import { EditorState, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { draftModule } from "./field-draft-fixture";
import { alts, body, carouselPos, load } from "./carousel-fixture";
import { carouselAt, itemPositions } from "../src/media/carousel";
import { moveAt } from "../src/ui/content/carousel-list";
import { withAttribute, jsxAttributes } from "../src/mdx-doc/attributes";

const { itemActions, itemAlt } = await import(
	"../src/ui/content/carousel-item"
);

const TWO =
	'<Carousel>\n\t<Image src={one} alt="First slide" />\n\t<Image src={one} alt="Second slide" />\n</Carousel>\n';

const itemView = (index = 0) => {
	const loaded = load(TWO);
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
	const carousel = () => carouselAt(host.state.doc, carouselPos(host.state));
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
		const carousel = carouselAt(host.state.doc, carouselPos(host.state))!;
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
