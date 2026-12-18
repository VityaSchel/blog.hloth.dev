import type { Node as PmNode } from "prosemirror-model";
import type {
	EditorView,
	NodeView,
	ViewMutationRecord,
} from "prosemirror-view";
import { jsxAttributes } from "../mdx-doc/attributes";
import { specForNode } from "../mdx-doc/schema";
import { placeholderCard } from "./pending-card";
import { blankCopy } from "./states";
import { BlankCard } from "./blank-card";
import type { RenderQueue } from "../render/queue";
import type { RenderOutcome } from "../api";
import {
	adoptChrome,
	isHtmlElement,
	lockChrome,
	setStringAttributes,
	SLOT_MARKER,
} from "./adopt";
import { createSlot, pinScrollStart, type ScrollPin } from "./slot";
import { fitsOneLine } from "../mdx-doc/line";
import { selectOnPointer } from "./component-pointer";
import { applyVisualRadius } from "./visual-radius";
import { PreviewMark } from "./preview-hint";
import type { PreviewStore } from "../previews/store";
import { viewKey, viewSpec } from "./strip-caption";
import { rendersSlot } from "./caption-slot";
import { PASSTHROUGH, POINTER_EVENTS, SCROLLERS } from "./container-events";

export class ContainerView implements NodeView {
	dom: HTMLElement;
	contentDOM?: HTMLElement;
	private generation = 0;
	private plain: boolean;
	private scrollPin?: ScrollPin;
	private blank: BlankCard;
	private preview: PreviewMark;

	constructor(
		private node: PmNode,
		private view: EditorView,
		private getPos: () => number | undefined,
		private queue: RenderQueue,
		previews?: PreviewStore,
	) {
		const name = String(node.attrs.name);
		const spec = viewSpec(node, specForNode(node.type.name));
		this.plain = spec === undefined && isHtmlElement(name);
		this.dom = document.createElement(
			this.plain ? name : (spec?.rootTag ?? "div"),
		);
		this.dom.classList.add("postkit-component");
		this.dom.dataset.component = name;
		this.contentDOM = createSlot(this.dom, spec, this.plain);
		this.dom.classList.toggle("postkit-strip", name === "Carousel");
		if (this.contentDOM && SCROLLERS.has(name))
			this.scrollPin = pinScrollStart(this.contentDOM);
		this.blank = new BlankCard(this.dom, view, getPos);
		this.preview = new PreviewMark(this.dom, previews, () => this.render());
		this.markOneLine();
		if (this.plain) this.applyPlain();
		else this.render(true);
	}

	private markOneLine() {
		this.contentDOM?.toggleAttribute(
			"data-postkit-one-line",
			fitsOneLine(this.node),
		);
	}

	private render(initial = false) {
		this.generation += 1;
		if (this.blank.show(this.node, this.contentDOM)) {
			this.dom.classList.remove("is-pending", "is-failed");
			this.preview.clear();
			return;
		}
		this.dom.classList.add("is-pending");
		if (!this.contentDOM && !this.dom.childElementCount)
			this.dom.replaceChildren(placeholderCard(this.node));
		this.preview.track(this.node);
		const outcome = initial
			? this.queue.whenVisible(this.dom, this.request())
			: this.queue.render(this.request());
		const generation = this.generation;
		const settle = (result: RenderOutcome) => {
			if (generation !== this.generation) return;
			if (this.view.composing)
				this.view.dom.addEventListener("compositionend", () => settle(result), {
					once: true,
				});
			else this.apply(result);
		};
		void outcome.then(settle);
	}

	private request() {
		return {
			name: String(this.node.attrs.name),
			attributes: jsxAttributes(this.node),
			children:
				this.contentDOM && rendersSlot(this.node) ? SLOT_MARKER : undefined,
		};
	}

	private applyPlain() {
		setStringAttributes(this.dom, jsxAttributes(this.node));
	}

	private apply(outcome: RenderOutcome) {
		const focused = this.view.hasFocus();
		if (outcome.status === "ok") {
			adoptChrome(this.dom, outcome.html, this.contentDOM);
			applyVisualRadius(this.dom);
			this.dom.classList.remove("is-pending", "is-failed");
		} else {
			this.dom.classList.remove("is-pending");
			this.dom.classList.add("is-failed");
			this.dom.dataset.error =
				outcome.status === "error" ? outcome.message : outcome.status;
			if (!this.contentDOM)
				this.dom.replaceChildren(placeholderCard(this.node));
		}
		this.preview.mark(outcome);
		if (focused) this.view.focus();
	}

	update(next: PmNode) {
		if (next.type !== this.node.type || viewKey(next) !== viewKey(this.node))
			return false;
		const changed =
			JSON.stringify(next.attrs.attributes) !==
				JSON.stringify(this.node.attrs.attributes) ||
			rendersSlot(next) !== rendersSlot(this.node) ||
			(!this.plain && this.blank.active !== (blankCopy(next) !== null));
		this.node = next;
		this.markOneLine();
		if (!changed) return true;
		if (this.plain) this.applyPlain();
		else this.render();
		return true;
	}

	selectNode() {
		this.dom.classList.add("is-selected");
		this.blank.select(true);
	}

	deselectNode() {
		this.dom.classList.remove("is-selected");
		this.blank.select(false);
	}

	stopEvent(event: Event) {
		if (this.blank.stopEvent(event) || this.preview.stopEvent(event))
			return true;
		const target = event.target instanceof Node ? event.target : null;
		if (this.contentDOM && target && this.contentDOM.contains(target))
			return false;
		if (target instanceof Element && target.closest("video, audio"))
			return true;
		if (PASSTHROUGH.has(event.type)) return false;
		if (event.type === "dragstart") {
			event.preventDefault();
			return true;
		}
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
		if (mutation.type === "selection") return false;
		const slot = this.contentDOM;
		if (mutation.type === "childList" && !slot?.contains(mutation.target))
			lockChrome(this.dom, slot);
		if (!slot || mutation.type === "attributes") return true;
		return !slot.contains(mutation.target);
	}

	destroy() {
		this.generation += 1;
		this.blank.destroy();
		this.preview.destroy();
		this.scrollPin?.disconnect();
		this.queue.release(this.dom);
	}
}
