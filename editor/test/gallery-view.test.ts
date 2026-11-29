import "./dom";
import { describe, expect, test } from "bun:test";
import type { EditorView } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import { GalleryView } from "../src/nodeviews/gallery";
import { itemRequests } from "../src/nodeviews/gallery-render";
import type { RenderQueue } from "../src/render/queue";
import type { RenderOutcome, RenderRequest } from "../src/api";

const SOURCE = [
	'import a from "./a.avif";',
	'import b from "./b.avif";',
	"",
	'<Gallery caption="[Bulka](https://example.org) bakery">',
	'\t<Image src={a} alt="first" />',
	'\t<Image src={b} alt="second">',
	"\t\tA [linked](https://example.org) caption",
	"\t</Image>",
	"</Gallery>",
	"",
	'<Sketch src={a} alt="cat" side="left" rotate={-6} />',
	"",
	"After.",
	"",
].join("\n");

const parsed = () => {
	const baseline = createBaseline(SOURCE);
	return { baseline, doc: docFromBaseline(baseline) };
};

const galleryOf = (doc: PmNode) => doc.child(0);

const fakeQueue = () => {
	const asked: RenderRequest[] = [];
	const outcome = (request: RenderRequest): RenderOutcome =>
		request.name === "Gallery"
			? {
					status: "ok",
					html: `<figure class="gallery"><div class="gallery-album">${request.children}</div></figure>`,
				}
			: { status: "ok", html: `<figure data-item="${request.name}"></figure>` };
	const queue = {
		render: async (request: RenderRequest) => {
			asked.push(request);
			return outcome(request);
		},
		whenVisible: async (_element: Element, request: RenderRequest) => {
			asked.push(request);
			return outcome(request);
		},
		release: () => undefined,
	};
	return { asked, queue: queue as unknown as RenderQueue };
};

const fakeView = () =>
	({
		composing: false,
		hasFocus: () => false,
		focus: () => undefined,
		dom: document.createElement("div"),
	}) as unknown as EditorView;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the gallery and sketch specs", () => {
	test("the mold post's shapes parse to gallery and sketch nodes and save byte-identically", () => {
		const { baseline, doc } = parsed();
		expect(doc.child(0).type.name).toBe("gallery");
		expect(doc.child(0).childCount).toBe(2);
		expect(doc.child(0).child(1).type.name).toBe("image");
		expect(doc.child(1).type.name).toBe("sketch");
		expect(serializeDoc(doc, baseline)).toBe(SOURCE);
	});
});

describe("gallery rendering", () => {
	test("each item is asked with its own attributes and its caption as a paragraph", () => {
		const [first, second] = itemRequests(galleryOf(parsed().doc));
		expect(first).toEqual({
			name: "Image",
			attributes: [
				{ kind: "expression", name: "src", value: "a" },
				{ kind: "string", name: "alt", value: "first" },
			],
			children: undefined,
		});
		expect(second.children).toBe(
			'<p>A <a href="https://example.org" rel="nofollow noreferrer" draggable="false">linked</a> caption</p>',
		);
	});

	test("the gallery is rendered once with the rendered items as its children", async () => {
		const { asked, queue } = fakeQueue();
		const gallery = galleryOf(parsed().doc);
		const view = new GalleryView(gallery, fakeView(), () => 0, queue);
		await settle();
		expect(asked.map((request) => request.name)).toEqual([
			"Image",
			"Image",
			"Gallery",
		]);
		expect(asked[2].attributes).toEqual([
			{
				kind: "string",
				name: "caption",
				value: "[Bulka](https://example.org) bakery",
			},
		]);
		expect(asked[2].children).toBe(
			'<figure data-item="Image" data-postkit-item="0"></figure><figure data-item="Image" data-postkit-item="1"></figure><span data-pm-slot="true"></span>',
		);
		expect(view.dom.className).toContain("gallery");
		expect(view.dom.querySelectorAll("[data-item]").length).toBe(2);
		expect(view.dom.classList.contains("is-pending")).toBe(false);
	});

	test("an unchanged gallery is not asked again and an item edit renders again", async () => {
		const { asked, queue } = fakeQueue();
		const gallery = galleryOf(parsed().doc);
		const view = new GalleryView(gallery, fakeView(), () => 0, queue);
		await settle();
		expect(view.update(gallery)).toBe(true);
		await settle();
		expect(asked.length).toBe(3);
		const item = gallery.child(0);
		const edited = gallery.copy(
			gallery.content.replaceChild(
				0,
				item.type.create(
					{
						...item.attrs,
						attributes: [
							{ kind: "expression", name: "src", value: "a" },
							{ kind: "string", name: "alt", value: "edited" },
						],
					},
					item.content,
				),
			),
		);
		expect(view.update(edited)).toBe(true);
		await settle();
		expect(asked.length).toBe(6);
		expect(asked[3].attributes[1]).toEqual({
			kind: "string",
			name: "alt",
			value: "edited",
		});
	});

	test("a failed item shows the placeholder card instead of a half gallery", async () => {
		const { queue } = fakeQueue();
		const failing = {
			...queue,
			whenVisible: async () =>
				({ status: "error", message: "unresolved: src" }) as RenderOutcome,
		} as unknown as RenderQueue;
		const view = new GalleryView(
			galleryOf(parsed().doc),
			fakeView(),
			() => 0,
			failing,
		);
		await settle();
		expect(view.dom.classList.contains("is-failed")).toBe(true);
		expect(view.dom.dataset.error).toBe("unresolved: src");
		expect(view.dom.querySelector(".postkit-placeholder")).not.toBeNull();
	});
});
