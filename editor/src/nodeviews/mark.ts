import type { Mark } from "prosemirror-model";
import type {
	MarkView,
	MarkViewConstructor,
	ViewMutationRecord,
} from "prosemirror-view";
import { jsxAttributes } from "../mdx-doc/attributes";
import type { RenderQueue } from "../render/queue";

import { lockChrome, setStringAttributes, SLOT_MARKER } from "./adopt";
import { isBlockComponentMark } from "./paragraph";
import { isComponentMark } from "../plugins/component-marks";

class ComponentMarkView implements MarkView {
	dom: HTMLElement;
	contentDOM: HTMLElement;

	constructor(mark: Mark, queue: RenderQueue) {
		this.dom = document.createElement("span");
		this.dom.className = "postkit-component-inline";
		this.dom.setAttribute("data-component", String(mark.attrs.name));
		if (isBlockComponentMark(mark)) this.dom.dataset.postkitFragment = "";
		this.contentDOM = document.createElement("span");
		this.contentDOM.setAttribute("data-postkit-inline-slot", "");
		void this.render(mark, queue);
	}

	ignoreMutation(mutation: ViewMutationRecord) {
		if (this.contentDOM.contains(mutation.target)) return false;
		if (mutation.type === "childList") lockChrome(this.dom, this.contentDOM);
		return true;
	}

	private async render(mark: Mark, queue: RenderQueue) {
		const outcome = await queue.render({
			name: String(mark.attrs.name),
			attributes: jsxAttributes(mark),
			children: SLOT_MARKER,
		});
		if (outcome.status !== "ok") {
			this.dom.append(this.contentDOM);
			return;
		}
		const staged = document.createElement("span");
		staged.innerHTML = outcome.html;
		const slot = staged.querySelector("[data-pm-slot]");
		if (slot) slot.replaceWith(this.contentDOM);
		this.dom.replaceChildren(...Array.from(staged.childNodes));
		if (!slot) this.dom.append(this.contentDOM);
		lockChrome(this.dom, this.contentDOM);
	}
}

export const markViews = (
	queue: RenderQueue,
): Record<string, MarkViewConstructor> => ({
	jsx: (mark: Mark) =>
		isComponentMark(mark)
			? new ComponentMarkView(mark, queue)
			: renderHtmlMark(mark),
});

const renderHtmlMark = (mark: Mark): MarkView => {
	const dom = document.createElement(String(mark.attrs.name));
	setStringAttributes(dom, jsxAttributes(mark));
	return { dom };
};
