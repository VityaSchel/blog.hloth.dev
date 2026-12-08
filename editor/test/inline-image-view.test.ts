import "./dom";
import { describe, expect, test } from "bun:test";
import { EditorState, NodeSelection } from "prosemirror-state";
import { DOMParser, DOMSerializer } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { EditorView } from "prosemirror-view";
import type { RenderQueue } from "../src/render/queue";
import type { RenderOutcome, RenderRequest } from "../src/api";
import {
	InlineImageView,
	inlineImageItem,
} from "../src/nodeviews/inline-image";
import {
	inlineImageAttrs,
	settingsAttributes,
} from "../src/mdx-doc/inline-image-attributes";
import { selectionGuard } from "../src/plugins/selection-guard";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { loaded } from "./doc-fixture";

const SOURCE = 'A ![smile](./a.avif "T") b.\n';
const HREF = "/@fs/post/a.avif?origWidth=48&origHeight=48&origFormat=avif";
const RENDERED = `<img src="/_image?href=${encodeURIComponent(HREF)}&w=24&h=24" alt="smile" class="inline-block h-6 w-auto align-middle">`;

const queueOf = (outcome: RenderOutcome) => {
	const asked: RenderRequest[] = [];
	const queue = {
		render: (request: RenderRequest) => {
			asked.push(request);
			return Promise.resolve(outcome);
		},
	} as unknown as RenderQueue;
	return { queue, asked };
};

const imageNode = () => loaded(SOURCE).doc.firstChild!.child(1);

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the inline image view", () => {
	test("asks the site's img component with src, alt and title", () => {
		expect(inlineImageItem(imageNode())).toEqual({
			name: "img",
			attributes: [
				{ kind: "string", name: "src", value: "./a.avif" },
				{ kind: "string", name: "alt", value: "smile" },
				{ kind: "string", name: "title", value: "T" },
			],
		});
	});

	test("shows the rendered picture, not draggable, with its original href", async () => {
		const { queue } = queueOf({ status: "ok", html: RENDERED });
		const view = new InlineImageView(imageNode(), queue);
		await settle();
		const image = view.dom.querySelector("img")!;
		expect(view.dom.classList.contains("postkit-inline-image")).toBe(true);
		expect(view.dom.contentEditable).toBe("false");
		expect(image.draggable).toBe(false);
		expect(image.dataset.href).toBe(HREF);
		expect(image.className).toBe("inline-block h-6 w-auto align-middle");
	});

	test("names the file instead of an empty pill when rendering fails", async () => {
		const { queue } = queueOf({ status: "error", message: "unresolved" });
		const view = new InlineImageView(imageNode(), queue);
		await settle();
		expect(view.dom.querySelector("img")).toBeNull();
		expect(view.dom.textContent).toBe("./a.avif");
		expect(view.dom.hasAttribute("data-render-failed")).toBe(true);
	});

	test("re-renders on a new alt and marks selection", async () => {
		const { queue, asked } = queueOf({ status: "ok", html: RENDERED });
		const node = imageNode();
		const view = new InlineImageView(node, queue);
		view.update(node.type.create({ ...node.attrs, alt: "grin" }));
		await settle();
		expect(asked.map((item) => item.attributes[1])).toEqual([
			{ kind: "string", name: "alt", value: "smile" },
			{ kind: "string", name: "alt", value: "grin" },
		]);
		view.selectNode();
		expect(view.dom.classList.contains("is-selected")).toBe(true);
		view.deselectNode();
		expect(view.dom.classList.contains("is-selected")).toBe(false);
	});
});

describe("inline image settings", () => {
	test("read as src and alt, and write alt back as one line", () => {
		const node = imageNode();
		expect(settingsAttributes(node)).toEqual([
			{ kind: "string", name: "src", value: "./a.avif" },
			{ kind: "string", name: "alt", value: "smile" },
		]);
		const attrs = inlineImageAttrs(node, [
			{ kind: "expression", name: "alt", value: '"two\\nlines"' },
		]);
		expect(attrs).toMatchObject({
			url: "./a.avif",
			alt: "two lines",
			title: "T",
		});
	});

	test("typing with the image selected writes after it", () => {
		const { baseline, doc } = loaded(SOURCE);
		const view = new EditorView(document.createElement("div"), {
			state: EditorState.create({ doc, plugins: [selectionGuard()] }),
		});
		view.dispatch(
			view.state.tr.setSelection(NodeSelection.create(view.state.doc, 3)),
		);
		const { from, to } = view.state.selection;
		const handled = view.someProp("handleTextInput", (handle) =>
			handle(view, from, to, "!", () =>
				view.state.tr.insertText("!", from, to),
			),
		);
		expect(handled).toBe(true);
		expect(serializeDoc(view.state.doc, baseline)).toBe(
			'A ![smile](./a.avif "T")! b.\n',
		);
		view.destroy();
	});
});

describe("copying text with an inline image", () => {
	test("keeps the image through the editor's own clipboard HTML", () => {
		const paragraph = loaded(SOURCE).doc.firstChild!;
		const dom = DOMSerializer.fromSchema(schema).serializeFragment(
			paragraph.content,
		);
		const holder = document.createElement("p");
		holder.append(dom);
		const parsed = DOMParser.fromSchema(schema).parse(holder);
		const image = parsed.firstChild!.child(1);
		expect(image.type.name).toBe("inlineImage");
		expect(image.attrs).toMatchObject({
			url: "./a.avif",
			alt: "smile",
			title: "T",
		});
	});

	test("an outside <img> stays out", () => {
		const holder = document.createElement("p");
		holder.innerHTML = 'a <img src="https://x.org/a.png" alt="x"> b';
		const parsed = DOMParser.fromSchema(schema).parse(holder);
		let images = 0;
		parsed.descendants((node) => {
			if (node.type.name === "inlineImage") images += 1;
		});
		expect(images).toBe(0);
	});
});
