import type { Node as PmNode } from "prosemirror-model";
import type { NodeView } from "prosemirror-view";
import type { JsxAttribute } from "../mdx-doc/attributes";
import type { RenderQueue } from "../render/queue";

export const INLINE_IMAGE_COMPONENT = "img";

export const inlineImageItem = (node: PmNode) => {
	const { url, alt, title } = node.attrs;
	const attributes: JsxAttribute[] = [
		{ kind: "string", name: "src", value: String(url) },
		{ kind: "string", name: "alt", value: String(alt) },
	];
	if (title) attributes.push({ kind: "string", name: "title", value: title });
	return { name: INLINE_IMAGE_COMPONENT, attributes };
};

const originalOf = (src: string) => {
	const url = new URL(src, "http://local");
	return url.pathname === "/_image"
		? (url.searchParams.get("href") ?? src)
		: src;
};

export const renderedImage = (html: string) => {
	const template = document.createElement("template");
	template.innerHTML = html;
	return template.content.querySelector("img");
};

export const missingImage = (node: PmNode) => {
	const missing = document.createElement("span");
	missing.className = "postkit-inline-image-missing";
	missing.textContent = String(node.attrs.url);
	missing.title = `Couldn't show ${String(node.attrs.url)}`;
	return missing;
};

export class InlineImageView implements NodeView {
	dom: HTMLElement;
	private generation = 0;

	constructor(
		private node: PmNode,
		private queue: RenderQueue,
	) {
		this.dom = document.createElement("span");
		this.dom.className = "postkit-inline postkit-inline-image";
		this.dom.contentEditable = "false";
		this.dom.dataset.inlineImage = String(node.attrs.url);
		void this.render();
	}

	private async render() {
		const generation = ++this.generation;
		const outcome = await this.queue.render(inlineImageItem(this.node));
		if (generation !== this.generation) return;
		const image = outcome.status === "ok" ? renderedImage(outcome.html) : null;
		this.dom.dataset.inlineImage = String(this.node.attrs.url);
		this.dom.toggleAttribute("data-render-failed", !image);
		if (!image) return this.dom.replaceChildren(missingImage(this.node));
		image.draggable = false;
		const src = image.getAttribute("src");
		if (src) image.dataset.href = originalOf(src);
		this.dom.replaceChildren(image);
	}

	selectNode() {
		this.dom.classList.add("is-selected");
	}

	deselectNode() {
		this.dom.classList.remove("is-selected");
	}

	stopEvent(event: Event) {
		if (event.type === "dragstart") event.preventDefault();
		return event.type === "dragstart";
	}

	ignoreMutation() {
		return true;
	}

	update(next: PmNode) {
		if (next.type !== this.node.type) return false;
		const changed =
			next.attrs.url !== this.node.attrs.url ||
			next.attrs.alt !== this.node.attrs.alt ||
			next.attrs.title !== this.node.attrs.title;
		this.node = next;
		if (changed) void this.render();
		return true;
	}
}
