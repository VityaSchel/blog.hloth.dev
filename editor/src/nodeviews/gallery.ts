import type { Node as PmNode } from "prosemirror-model";
import type {
	EditorView,
	NodeView,
	ViewMutationRecord,
} from "prosemirror-view";
import type { RenderQueue } from "../render/queue";
import type { RenderOutcome, RenderRequest } from "../api";
import { adoptChrome } from "./adopt";
import { placeholderCard } from "./pending-card";
import { selectOnPointer } from "./component-pointer";
import { applyVisualRadius } from "./visual-radius";
import {
	galleryRequest,
	itemRequests,
	renderSignature,
} from "./gallery-render";
import { placeCells, watchCells } from "./gallery-cells";

const POINTER_EVENTS = new Set(["mousedown", "mouseup", "click", "dragstart"]);
const PASSTHROUGH = new Set(["drop", "dragover", "dragenter"]);

const failure = (outcomes: RenderOutcome[]) =>
	outcomes.find((outcome) => outcome.status !== "ok");

export class GalleryView implements NodeView {
	dom: HTMLElement;
	contentDOM: HTMLElement;
	private generation = 0;
	private unwatch: () => void;
	private signature: string;

	constructor(
		private node: PmNode,
		private view: EditorView,
		private getPos: () => number | undefined,
		private queue: RenderQueue,
	) {
		this.dom = document.createElement("figure");
		this.dom.classList.add("postkit-component");
		this.dom.dataset.component = String(node.attrs.name);
		this.contentDOM = document.createElement("div");
		this.contentDOM.dataset.postkitSlot = "";
		this.signature = renderSignature(node);
		this.unwatch = watchCells(this.dom, this.contentDOM, this.place);
		this.empty();
		void this.render(true);
	}

	private place = () => {
		if (!this.dom.classList.contains("is-pending"))
			placeCells(this.dom, this.contentDOM);
	};

	private empty() {
		const card = itemRequests(this.node).length
			? [placeholderCard(this.node)]
			: [];
		this.dom.replaceChildren(...card, this.contentDOM);
	}

	private async render(initial = false) {
		const generation = ++this.generation;
		const [first, ...rest] = itemRequests(this.node);
		if (!first) {
			this.dom.classList.remove("is-pending", "is-failed");
			this.empty();
			return this.place();
		}
		this.dom.classList.add("is-pending");
		const ask = (request: RenderRequest) => this.queue.render(request);
		const lead = initial
			? await this.queue.whenVisible(this.dom, first)
			: await ask(first);
		const outcomes = [lead, ...(await Promise.all(rest.map(ask)))];
		const failed = failure(outcomes);
		const outcome =
			failed ??
			(await ask(
				galleryRequest(
					this.node,
					outcomes.map((item) => (item.status === "ok" ? item.html : "")),
				),
			));
		if (generation !== this.generation) return;
		if (this.view.composing)
			this.view.dom.addEventListener(
				"compositionend",
				() => generation === this.generation && this.apply(outcome),
				{ once: true },
			);
		else this.apply(outcome);
	}

	private apply(outcome: RenderOutcome) {
		const focused = this.view.hasFocus();
		this.dom.classList.remove("is-pending");
		if (outcome.status === "ok") {
			adoptChrome(this.dom, outcome.html, this.contentDOM);
			applyVisualRadius(this.dom);
			this.dom.classList.remove("is-failed");
			delete this.dom.dataset.error;
		} else {
			this.dom.classList.add("is-failed");
			this.dom.dataset.error =
				outcome.status === "error" ? outcome.message : outcome.status;
			this.empty();
		}
		this.place();
		if (focused) this.view.focus();
	}

	update(next: PmNode) {
		if (
			next.type !== this.node.type ||
			next.attrs.name !== this.node.attrs.name
		)
			return false;
		this.node = next;
		const signature = renderSignature(next);
		if (signature === this.signature) return true;
		this.signature = signature;
		void this.render();
		return true;
	}

	selectNode() {
		this.dom.classList.add("is-selected");
	}

	deselectNode() {
		this.dom.classList.remove("is-selected");
	}

	stopEvent(event: Event) {
		const target = event.target instanceof Element ? event.target : null;
		if (target && this.contentDOM.contains(target)) return false;
		if (target?.closest("video, audio")) return true;
		if (PASSTHROUGH.has(event.type)) return false;
		if (event.type === "dragstart") {
			event.preventDefault();
			return true;
		}
		if (event.type === "mousedown")
			return selectOnPointer(this.view, event, this.getPos(), false);
		return POINTER_EVENTS.has(event.type);
	}

	ignoreMutation(mutation: ViewMutationRecord) {
		return mutation.type !== "selection";
	}

	destroy() {
		this.generation += 1;
		this.unwatch();
		this.queue.release(this.dom);
	}
}
