import { NodeSelection } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import type { EditorView, NodeView } from "prosemirror-view";
import { shiftExtends } from "../plugins/block-selection-extend";

export class OpaqueView implements NodeView {
	dom: HTMLElement;

	constructor(
		private node: PmNode,
		private view: EditorView,
		private getPos: () => number | undefined,
	) {
		this.dom = document.createElement("pre");
		this.dom.className = "postkit-opaque";
		this.dom.contentEditable = "false";
		this.dom.dataset.opaque = String(node.attrs.mdastType);
		this.fill();
	}

	private fill() {
		this.dom.textContent = String(this.node.attrs.value ?? "").trim();
	}

	update(next: PmNode) {
		if (next.type !== this.node.type) return false;
		this.node = next;
		this.dom.dataset.opaque = String(next.attrs.mdastType);
		this.fill();
		return true;
	}

	selectNode() {
		this.dom.classList.add("is-selected");
	}

	deselectNode() {
		this.dom.classList.remove("is-selected");
	}

	stopEvent(event: Event) {
		if (event.type !== "mousedown") return false;
		const pos = this.getPos();
		if (shiftExtends(this.view, event, pos)) return true;
		event.preventDefault();
		if (pos === undefined) return true;
		this.view.focus();
		this.view.dispatch(
			this.view.state.tr.setSelection(
				NodeSelection.create(this.view.state.doc, pos),
			),
		);
		return true;
	}

	ignoreMutation() {
		return true;
	}
}
