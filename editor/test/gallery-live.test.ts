import "./dom";
import { afterEach, describe, expect, mock, test } from "bun:test";
import { EditorState, NodeSelection, TextSelection } from "prosemirror-state";
import { EditorView, type NodeViewConstructor } from "prosemirror-view";
import { history, undo } from "prosemirror-history";
import { GalleryView } from "../src/nodeviews/gallery";
import { carouselItemGuard } from "../src/plugins/carousel-item-guard";
import { galleryMark } from "../src/plugins/gallery-mark";
import { albumAt } from "../src/media/carousel";
import { convertImageForm } from "../src/chrome/image-conversions";
import { moveAt, removeAt, selectItem } from "../src/ui/content/carousel-list";
import type { RenderOutcome, RenderRequest } from "../src/api";
import type { RenderQueue } from "../src/render/queue";
import { alts, galleryPos, load, THREE_GALLERY } from "./carousel-fixture";

class NoBlankCard {
	active = false;
	show = () => false;
	select = () => undefined;
	stopEvent = () => false;
	ignoreMutation = () => false;
	destroy = () => undefined;
}

mock.module("../src/nodeviews/blank-card", () => ({ BlankCard: NoBlankCard }));
mock.module("../src/nodeviews/component-pointer", () => ({
	selectOnPointer: () => true,
}));

const { GalleryItemView, inGallery } =
	await import("../src/nodeviews/gallery-item");

const cells = (children: string) =>
	children.replace(
		/<figure[^>]*>.*?<\/figure>/g,
		(figure) => `<div class="gallery-cell">${figure}</div>`,
	);

const render = ({ name, children = "" }: RenderRequest): RenderOutcome => {
	if (name !== "Gallery")
		return { status: "ok", html: "<figure><img></figure>" };
	const [items, slot] = children.split("<span");
	return {
		status: "ok",
		html: `<figure class="gallery"><div class="gallery-album">${cells(items)}</div><span${slot}</figure>`,
	};
};

const queue = {
	render: async (request: RenderRequest) => render(request),
	whenVisible: async (_: Element, request: RenderRequest) => render(request),
	release: () => undefined,
} as unknown as RenderQueue;

const views: EditorView[] = [];

afterEach(() => {
	for (const view of views.splice(0)) view.destroy();
});

const open = (source = THREE_GALLERY) => {
	const image: NodeViewConstructor = (node, view, getPos) =>
		inGallery(view, getPos)
			? new GalleryItemView(node, view, getPos)
			: { dom: document.createElement("figure") };
	const gallery: NodeViewConstructor = (node, view, getPos) =>
		new GalleryView(node, view, getPos, queue);
	const place = document.createElement("div");
	document.body.append(place);
	const view = new EditorView(place, {
		state: EditorState.create({
			doc: load(`Before.\n\n${source}\nAfter.\n`).state.doc,
			plugins: [history(), carouselItemGuard(), galleryMark()],
		}),
		nodeViews: { image, gallery },
	});
	views.push(view);
	return view;
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const items = (view: EditorView) => [
	...view.dom.querySelectorAll<HTMLElement>(
		'[data-component="Gallery"] > [data-postkit-slot] > [data-component]',
	),
];

const album = (view: EditorView) =>
	albumAt(view.state.doc, galleryPos(view.state))!;

describe("a live gallery", () => {
	test("each item is a bare overlay over the rendered grid", async () => {
		const view = open();
		await settle();
		expect(items(view)).toHaveLength(3);
		expect(items(view).map((item) => item.childElementCount)).toEqual([
			0, 0, 0,
		]);
		expect(view.dom.querySelectorAll("[data-postkit-item]")).toHaveLength(3);
		expect(items(view).map((item) => item.dataset.postkitCell)).toEqual([
			"0",
			"1",
			"2",
		]);
	});

	test("selecting an item marks that item and not the gallery", async () => {
		const view = open();
		await settle();
		view.dispatch(selectItem(view.state, album(view), 1)!);
		expect(
			items(view).map((item) => item.classList.contains("is-selected")),
		).toEqual([false, true, false]);
		expect(
			view.dom.querySelector('[data-component="Gallery"]')!.classList,
		).not.toContain("is-selected");
	});

	test("moving and removing items keeps overlays and document in step", async () => {
		const view = open();
		await settle();
		view.dispatch(moveAt(view.state, album(view), 0, 2)!);
		await settle();
		expect(alts(view.state)).toEqual(["b", "c", "a"]);
		expect(items(view).map((item) => item.dataset.postkitCell)).toEqual([
			"0",
			"1",
			"2",
		]);
		expect(items(view)[2].classList).toContain("is-selected");
		view.dispatch(removeAt(view.state, album(view), 0));
		await settle();
		expect(items(view)).toHaveLength(2);
		expect(view.dom.querySelectorAll("[data-postkit-item]")).toHaveLength(2);
	});

	test.each([
		["carousel", 0],
		["gallery", 3],
	] as const)(
		"switching to a %s gives its items fresh views",
		async (form, own) => {
			const from = form === "carousel" ? "Gallery" : "Carousel";
			const view = open(THREE_GALLERY.replaceAll("Gallery", from));
			await settle();
			const pos = view.state.doc.child(0).nodeSize;
			const before = view.dom.querySelectorAll(".postkit-cell").length;
			expect(before).toBe(3 - own);
			convertImageForm(pos, form)(view.state, view.dispatch);
			await settle();
			expect(view.dom.querySelectorAll(".postkit-cell")).toHaveLength(own);
			undo(view.state, view.dispatch);
			await settle();
			expect(view.dom.querySelectorAll(".postkit-cell")).toHaveLength(before);
		},
	);

	test("a render never moves the selection off the item", async () => {
		const view = open();
		await settle();
		view.dispatch(selectItem(view.state, album(view), 1)!);
		const pos = galleryPos(view.state) + 1;
		const node = view.state.doc.nodeAt(pos)!;
		view.dispatch(
			view.state.tr.setNodeMarkup(pos, undefined, {
				...node.attrs,
				attributes: [
					...node.attrs.attributes.slice(0, 1),
					{ kind: "string", name: "alt", value: "edited" },
				],
			}),
		);
		await settle();
		expect(alts(view.state)).toEqual(["edited", "b", "c"]);
		expect(view.state.selection).toBeInstanceOf(NodeSelection);
		expect(view.state.selection.$from.index()).toBe(1);
		expect(items(view)[1].classList).toContain("is-selected");
	});

	test("a caret set inside an item becomes the gallery", async () => {
		const view = open();
		await settle();
		const at = galleryPos(view.state) + 2;
		view.dispatch(
			view.state.tr.setSelection(TextSelection.create(view.state.doc, at)),
		);
		const { selection } = view.state;
		expect((selection as NodeSelection).node.type.name).toBe("gallery");
	});
});
