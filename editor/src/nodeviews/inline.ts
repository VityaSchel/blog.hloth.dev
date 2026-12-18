import type { Node as PmNode } from "prosemirror-model";
import type { NodeView } from "prosemirror-view";
import { jsxAttributes } from "../mdx-doc/attributes";
import type { RenderQueue } from "../render/queue";
import { adoptChrome, isHtmlElement, setStringAttributes } from "./adopt";

export class InlineComponentView implements NodeView {
	dom: HTMLElement;
	private generation = 0;

	constructor(
		private node: PmNode,
		private queue: RenderQueue,
	) {
		this.dom = document.createElement("span");
		this.dom.className = "postkit-inline";
		this.dom.contentEditable = "false";
		this.dom.setAttribute("data-component", String(node.attrs.name));
		void this.render();
	}

	private async render() {
		const generation = ++this.generation;
		const name = String(this.node.attrs.name);
		const attributes = jsxAttributes(this.node);
		if (isHtmlElement(name)) {
			const element = document.createElement(name);
			setStringAttributes(element, attributes);
			this.dom.replaceChildren(element);
			return;
		}
		const outcome = await this.queue.render({ name, attributes });
		if (generation !== this.generation) return;
		if (outcome.status === "ok") adoptChrome(this.dom, outcome.html);
		else this.dom.textContent = `<${name}/>`;
		for (const image of Array.from(this.dom.querySelectorAll("img")))
			image.draggable = false;
	}

	stopEvent(event: Event) {
		if (event.type === "dragstart") event.preventDefault();
		return event.type === "dragstart";
	}

	update(next: PmNode) {
		if (next.type !== this.node.type) return false;
		const changed =
			JSON.stringify(next.attrs) !== JSON.stringify(this.node.attrs);
		this.node = next;
		if (changed) void this.render();
		return true;
	}
}
