import "./dom";
import { describe, expect, mock, test } from "bun:test";
import type { EditorView } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import { createBaseline, docFromBaseline } from "../src/mdx-doc/serialize";
import type { RenderQueue } from "../src/render/queue";
import type { RenderOutcome, RenderRequest } from "../src/api";

class NoBlankCard {
	active = false;
	show = () => false;
	select = () => undefined;
	stopEvent = () => false;
	ignoreMutation = () => false;
	destroy = () => undefined;
}

mock.module("../src/nodeviews/blank-card", () => ({ BlankCard: NoBlankCard }));

const { ContainerView } = await import("../src/nodeviews/container");

const carouselOf = (opening: string) => {
	const source = `import a from "./a.avif";\n\n${opening}\n\t<Image src={a} alt="one" />\n\t<Image src={a} alt="two" />\n</Carousel>\n`;
	let found: PmNode | undefined;
	docFromBaseline(createBaseline(source)).descendants((node) => {
		if (node.type.name === "carousel") found = node;
		return !found;
	});
	return found!;
};

const strip = (children = "") =>
	`<div class="full-bleed carousel-items flex">${children}</div>`;

const rendered = (request: RenderRequest): RenderOutcome => {
	const caption = request.attributes.find(
		(attribute) => attribute.kind === "string" && attribute.name === "caption",
	);
	const value = caption && "value" in caption ? caption.value.trim() : "";
	return {
		status: "ok",
		html: value
			? `<figure class="full-bleed carousel">${strip(request.children)}<figcaption class="carousel-caption"><p>${value}</p></figcaption></figure>`
			: strip(request.children),
	};
};

const queue = {
	render: async (request: RenderRequest) => rendered(request),
	whenVisible: async (_element: Element, request: RenderRequest) =>
		rendered(request),
	release: () => undefined,
} as unknown as RenderQueue;

const view = {
	composing: false,
	hasFocus: () => false,
	focus: () => undefined,
	dom: document.createElement("div"),
} as unknown as EditorView;

const mount = async (opening: string) => {
	const node = carouselOf(opening);
	const container = new ContainerView(node, view, () => 0, queue);
	await new Promise((resolve) => setTimeout(resolve, 0));
	return container;
};

describe("a carousel's caption on the canvas", () => {
	test("without a caption the node is the strip itself, as on the site", async () => {
		const { dom, contentDOM } = await mount("<Carousel>");
		expect(dom.tagName).toBe("DIV");
		expect(contentDOM).toBe(dom);
		expect(dom.classList.contains("carousel-items")).toBe(true);
		expect(dom.querySelector("figcaption")).toBeNull();
	});

	test("with a caption the strip sits in a figure above the caption", async () => {
		const { dom, contentDOM } = await mount('<Carousel caption="Two pets">');
		expect(dom.tagName).toBe("FIGURE");
		expect([...dom.classList]).toEqual(
			expect.arrayContaining(["full-bleed", "carousel", "postkit-strip"]),
		);
		expect(contentDOM?.parentElement).toBe(dom);
		expect(contentDOM?.classList.contains("carousel-items")).toBe(true);
		const caption = dom.querySelector(":scope > figcaption")!;
		expect(caption.textContent).toBe("Two pets");
		expect(caption.getAttribute("contenteditable")).toBe("false");
		expect(contentDOM?.nextElementSibling).toBe(caption);
	});

	test("an empty caption keeps the bare strip, a literal one counts", async () => {
		expect((await mount('<Carousel caption="  ">')).dom.tagName).toBe("DIV");
		expect(
			(await mount('<Carousel caption={"Two\\nlines"}>')).dom.tagName,
		).toBe("FIGURE");
	});

	test("adding or clearing the caption redraws the node, editing it does not", async () => {
		const bare = await mount("<Carousel>");
		expect(bare.update(carouselOf('<Carousel caption="Two pets">'))).toBe(
			false,
		);
		const captioned = await mount('<Carousel caption="Two pets">');
		expect(captioned.update(carouselOf('<Carousel caption="Pets">'))).toBe(
			true,
		);
		expect(captioned.update(carouselOf("<Carousel>"))).toBe(false);
	});
});
