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

const sourceWith = (caption: string) =>
	[
		'import a from "./a.avif";',
		'import b from "./b.avif";',
		"",
		"<Gallery>",
		'\t<Image src={a} alt="first" />',
		'\t<Image src={b} alt="second">',
		`\t\t${caption}`,
		"\t</Image>",
		"</Gallery>",
		"",
	].join("\n");

const CAPTION =
	'A small ![](./c.avif) inside <Emoji icon="bonk" /> and <br /> here';
const PICTURE =
	'<img src="/_image?href=c" alt="" width="22" height="24" class="inline-block h-6 w-auto align-middle" draggable="false">';
const EMOJI =
	'<span class="relative inline-block align-middle" style="width: 24px; height: 24px;"><img width="24" height="24" src="/bonk.webp" alt="bonk emoji" draggable="false"></span>';

const galleryOf = (source: string) => {
	const baseline = createBaseline(source);
	return { baseline, doc: docFromBaseline(baseline) };
};

const rendered = (request: RenderRequest, failing: Set<string>) => {
	if (failing.has(request.name))
		return { status: "error", message: "unresolved: src" } as const;
	if (request.name === "img") return { status: "ok", html: PICTURE } as const;
	if (request.name === "Emoji") return { status: "ok", html: EMOJI } as const;
	if (request.name === "Gallery")
		return {
			status: "ok",
			html: `<figure class="gallery">${request.children}</figure>`,
		} as const;
	return {
		status: "ok",
		html: `<figure data-item="${request.name}"><figcaption>${request.children ?? ""}</figcaption></figure>`,
	} as const;
};

const fakeQueue = (failing = new Set<string>()) => {
	const asked: RenderRequest[] = [];
	const answer = async (request: RenderRequest): Promise<RenderOutcome> => {
		asked.push(request);
		return rendered(request, failing);
	};
	const queue = {
		render: answer,
		whenVisible: (_element: Element, request: RenderRequest) => answer(request),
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

const viewOf = async (gallery: PmNode, failing?: Set<string>) => {
	const { asked, queue } = fakeQueue(failing);
	const view = new GalleryView(gallery, fakeView(), () => 0, queue);
	await settle();
	return { asked, view };
};

describe("inline pictures and emoji in a gallery caption", () => {
	test("the caption keeps its source bytes", () => {
		const source = sourceWith(CAPTION);
		const { baseline, doc } = galleryOf(source);
		expect(serializeDoc(doc, baseline)).toBe(source);
	});

	test("are rendered by the site first and shown inside the caption with their src", async () => {
		const { asked, view } = await viewOf(
			galleryOf(sourceWith(CAPTION)).doc.child(0),
		);
		expect(asked.map((request) => request.name)).toEqual([
			"img",
			"Emoji",
			"Image",
			"Image",
			"Gallery",
		]);
		expect(asked[0].attributes).toEqual([
			{ kind: "string", name: "src", value: "./c.avif" },
			{ kind: "string", name: "alt", value: "" },
		]);
		expect(asked[1].attributes).toEqual([
			{ kind: "string", name: "icon", value: "bonk" },
		]);
		expect(asked[3].children).toBe(
			`<p>A small ${PICTURE} inside ${EMOJI} and <br> here</p>`,
		);
		const caption = view.dom.querySelector(
			'[data-postkit-item="1"] figcaption',
		)!;
		const picture = caption.querySelector("img.inline-block")!;
		expect(picture.getAttribute("src")).toBe("/_image?href=c");
		expect(caption.querySelector("[data-postkit-inline-image]")).toBeNull();
		expect(caption.querySelector('[data-component="Emoji"]')).toBeNull();
		expect(caption.querySelector('img[alt="bonk emoji"]')).not.toBeNull();
		expect(view.dom.classList.contains("is-pending")).toBe(false);
	});

	test("a picture or emoji the site can't render shows what it is and keeps the gallery", async () => {
		const failing = new Set(["img", "Emoji"]);
		const { asked, view } = await viewOf(
			galleryOf(sourceWith(CAPTION)).doc.child(0),
			failing,
		);
		expect(asked.at(-1)?.name).toBe("Gallery");
		expect(asked[3].children).toBe(
			'<p>A small <span class="postkit-inline-image-missing" title="Couldn\'t show ./c.avif">./c.avif</span> inside <span>&lt;Emoji/&gt;</span> and <br> here</p>',
		);
		expect(view.dom.classList.contains("is-failed")).toBe(false);
	});

	test("a changed emoji renders the gallery again, an unchanged one does not", async () => {
		const gallery = galleryOf(sourceWith(CAPTION)).doc.child(0);
		const { asked, view } = await viewOf(gallery);
		expect(view.update(gallery)).toBe(true);
		await settle();
		expect(asked.length).toBe(5);
		const other = galleryOf(
			sourceWith(CAPTION.replace("bonk", "smile")),
		).doc.child(0);
		expect(view.update(other)).toBe(true);
		await settle();
		expect(asked.slice(5).map((request) => request.name)).toEqual([
			"img",
			"Emoji",
			"Image",
			"Image",
			"Gallery",
		]);
		expect(asked[6].attributes).toEqual([
			{ kind: "string", name: "icon", value: "smile" },
		]);
	});

	test("a caption without pictures asks for nothing more than before", () => {
		const [, second] = itemRequests(
			galleryOf(sourceWith("Just *words*")).doc.child(0),
		);
		expect(second.children).toBe("<p>Just <em>words</em></p>");
	});
});
