import type { Node as PmNode } from "prosemirror-model";
import type { NodeView, ViewMutationRecord } from "prosemirror-view";
import { TABLE_SCROLL_CLASS } from "blog.hloth.dev-shared/src/table-scroll";

const SCROLLED = "data-postkit-scrolled";

export class TableView implements NodeView {
	dom: HTMLElement;
	contentDOM: HTMLElement;

	constructor(private node: PmNode) {
		this.dom = document.createElement("div");
		this.dom.className = TABLE_SCROLL_CLASS;
		this.contentDOM = this.dom.appendChild(document.createElement("table"));
		this.dom.addEventListener("scroll", this.markScrolled, { passive: true });
	}

	private markScrolled = () => {
		this.dom.toggleAttribute(SCROLLED, this.dom.scrollLeft > 0);
	};

	update(next: PmNode) {
		if (next.type !== this.node.type) return false;
		this.node = next;
		return true;
	}

	ignoreMutation(mutation: ViewMutationRecord) {
		return mutation.type === "attributes" && mutation.target === this.dom;
	}

	destroy() {
		this.dom.removeEventListener("scroll", this.markScrolled);
	}
}
