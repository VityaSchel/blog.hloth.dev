import "./dom";
import { describe, expect, mock, test } from "bun:test";
import type { EditorView } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import { createBaseline, docFromBaseline } from "../src/mdx-doc/serialize";
import { SLOT_MARKER } from "../src/nodeviews/adopt";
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

const nodeOf = (source: string, type: string) => {
	let found: PmNode | undefined;
	docFromBaseline(createBaseline(source)).descendants((node) => {
		if (node.type.name === type) found = node;
		return !found;
	});
	return found!;
};

const URL = "https://www.youtube.com/watch?v=SaXj8yW1Sps";
const BARE = `<Embed url="${URL}" />\n`;
const CAPTIONED = `<Embed url="${URL}">\n\tA talk\n</Embed>\n`;
const ISLAND =
	'<div data-island><figure><div class="relative max-w-full rounded-lg">Load widget</div></figure></div>';
const CAPTION_STYLE =
	"--max-width-px: 680px; --max-width: var(--max-width-px);";

const site = (request: RenderRequest): RenderOutcome => ({
	status: "ok",
	html:
		request.children === undefined
			? ISLAND
			: `<figure class="captioned-embed">${ISLAND}<figcaption style="${CAPTION_STYLE}" class="caption">${request.children}</figcaption></figure>`,
});

const requests: RenderRequest[] = [];

const queue = {
	render: async (request: RenderRequest) => {
		requests.push(request);
		return site(request);
	},
	whenVisible: async (_element: Element, request: RenderRequest) => {
		requests.push(request);
		return site(request);
	},
	release: () => undefined,
} as unknown as RenderQueue;

const view = {
	composing: false,
	hasFocus: () => false,
	focus: () => undefined,
	dom: document.createElement("div"),
} as unknown as EditorView;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const mount = async (source: string, type = "embed") => {
	requests.length = 0;
	const container = new ContainerView(
		nodeOf(source, type),
		view,
		() => 0,
		queue,
	);
	await settle();
	return container;
};

const expectBarePlayer = (container: InstanceType<typeof ContainerView>) => {
	const { dom, contentDOM } = container;
	expect(dom.tagName).toBe("FIGURE");
	expect(dom.classList.contains("captioned-embed")).toBe(false);
	expect(dom.querySelector("[data-island]")).toBeNull();
	expect(dom.firstElementChild?.textContent).toBe("Load widget");
	expect(dom.lastElementChild).toBe(contentDOM!);
	expect(contentDOM!.hasAttribute("style")).toBe(false);
};

const expectCaptionBelow = (container: InstanceType<typeof ContainerView>) => {
	const { dom, contentDOM } = container;
	expect(dom.classList.contains("captioned-embed")).toBe(true);
	expect(contentDOM!.tagName).toBe("FIGCAPTION");
	expect(contentDOM!.parentElement).toBe(dom);
	expect(contentDOM!.previousElementSibling?.matches("[data-island]")).toBe(
		true,
	);
	expect(contentDOM!.closest("[data-island]")).toBeNull();
	expect(contentDOM!.getAttribute("style")).toBe(CAPTION_STYLE);
	expect(dom.querySelectorAll("figcaption")).toHaveLength(1);
};

describe("an embed's caption on the canvas", () => {
	test("without a caption it renders as the site's bare player", async () => {
		const container = await mount(BARE);
		expect(requests.map((request) => request.children)).toEqual([undefined]);
		expectBarePlayer(container);
	});

	test("with a caption the slot is the figcaption below the player, outside it", async () => {
		const container = await mount(CAPTIONED);
		expect(requests.map((request) => request.children)).toEqual([SLOT_MARKER]);
		expectCaptionBelow(container);
	});

	test("adding the caption renders the captioned figure, removing it the bare player", async () => {
		const container = await mount(BARE);
		expect(container.update(nodeOf(CAPTIONED, "embed"))).toBe(true);
		await settle();
		expect(requests.at(-1)?.children).toBe(SLOT_MARKER);
		expectCaptionBelow(container);
		expect(container.update(nodeOf(BARE, "embed"))).toBe(true);
		await settle();
		expect(requests.at(-1)?.children).toBeUndefined();
		expectBarePlayer(container);
		expect(requests).toHaveLength(3);
	});

	test("typing in a caption that is already there renders nothing", async () => {
		const container = await mount(CAPTIONED);
		const typed = CAPTIONED.replace("A talk", "A talk by me");
		expect(container.update(nodeOf(typed, "embed"))).toBe(true);
		await settle();
		expect(requests).toHaveLength(1);
	});

	test("an image keeps asking for its slot with or without a caption", async () => {
		const image = `import a from "./a.avif";\n\n<Image src={a} alt="one" />\n`;
		await mount(image, "image");
		expect(requests.map((request) => request.children)).toEqual([SLOT_MARKER]);
	});
});
