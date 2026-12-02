import type { Node as PmNode } from "prosemirror-model";
import type {
	EditorView,
	NodeView,
	ViewMutationRecord,
} from "prosemirror-view";
import { GALLERY } from "../media/carousel";
import { selectOnPointer } from "./component-pointer";
import { BlankCard } from "./blank-card";
import { revealCell } from "./gallery-cells";

const POINTER_EVENTS = new Set(["mousedown", "mouseup", "click", "dragstart"]);

export const inGallery = (
	view: EditorView,
	getPos: () => number | undefined,
) => {
	const pos = getPos();
	return (
		pos !== undefined &&
		view.state.doc.resolve(pos).parent.type.name === GALLERY
	);
};

export class GalleryItemView implements NodeView {
	dom: HTMLElement;
	private blank: BlankCard;

	constructor(
		private node: PmNode,
		private view: EditorView,
		private getPos: () => number | undefined,
	) {
		this.dom = document.createElement("div");
		this.dom.classList.add("postkit-cell");
		this.dom.dataset.component = String(node.attrs.name);
		this.blank = new BlankCard(this.dom, view, getPos);
		this.show();
	}

	private show() {
		const blank = this.blank.show(this.node, undefined);
		this.dom.classList.toggle("postkit-component", blank);
	}

	update(next: PmNode) {
		if (
			next.type !== this.node.type ||
			next.attrs.name !== this.node.attrs.name
		)
			return false;
		this.node = next;
		this.show();
		return true;
	}

	selectNode() {
		this.dom.classList.add("is-selected");
		this.blank.select(true);
		revealCell(this.dom);
	}

	deselectNode() {
		this.dom.classList.remove("is-selected");
		this.blank.select(false);
		revealCell(this.dom);
	}

	stopEvent(event: Event) {
		if (this.blank.stopEvent(event)) return true;
		if (event.type === "dragstart") event.preventDefault();
		if (event.type === "mousedown")
			return selectOnPointer(
				this.view,
				event,
				this.getPos(),
				this.blank.active,
			);
		return POINTER_EVENTS.has(event.type);
	}

	ignoreMutation(mutation: ViewMutationRecord) {
		if (this.blank.ignoreMutation(mutation)) return true;
		return mutation.type !== "selection";
	}

	destroy() {
		this.blank.destroy();
	}
}
