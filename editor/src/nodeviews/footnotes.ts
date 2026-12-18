import type { Node as PmNode } from "prosemirror-model";
import type {
	EditorView,
	NodeView,
	ViewMutationRecord,
} from "prosemirror-view";
import { footnoteOrdinal } from "../footnotes";
import { footnoteLabel } from "../mdx-doc/schema/nodes";

const references = new WeakMap<EditorView, Set<FootnoteReferenceView>>();

const registered = (view: EditorView) => {
	const found = references.get(view) ?? new Set<FootnoteReferenceView>();
	references.set(view, found);
	return found;
};

const element = <K extends keyof HTMLElementTagNameMap>(
	tag: K,
	attributes: Record<string, string>,
	...children: (Node | string)[]
) => {
	const node = document.createElement(tag);
	for (const [name, value] of Object.entries(attributes))
		node.setAttribute(name, value);
	node.append(...children);
	return node;
};

export class FootnoteReferenceView implements NodeView {
	dom: HTMLElement;
	private link: HTMLAnchorElement;

	constructor(
		private node: PmNode,
		private view: EditorView,
	) {
		this.link = element("a", {
			"data-footnote-ref": "",
			"aria-describedby": "footnote-label",
			draggable: "false",
		});
		this.link.addEventListener("click", (event) => event.preventDefault());
		this.dom = element("sup", { class: "postkit-footnote-ref" }, this.link);
		registered(view).add(this);
		this.render();
	}

	render() {
		const identifier = String(this.node.attrs.identifier);
		const label = footnoteLabel(this.node);
		this.dom.dataset.postkitFootnote = label;
		this.link.href = `#user-content-fn-${identifier}`;
		this.link.id = `user-content-fnref-${identifier}`;
		const ordinal = footnoteOrdinal(this.view.state.doc, identifier);
		this.link.textContent = String(ordinal || label);
	}

	update(next: PmNode) {
		if (next.type !== this.node.type) return false;
		this.node = next;
		this.render();
		return true;
	}

	ignoreMutation() {
		return true;
	}

	destroy() {
		references.get(this.view)?.delete(this);
	}
}

export class FootnotesView implements NodeView {
	dom: HTMLElement;
	contentDOM: HTMLElement;

	constructor(
		private node: PmNode,
		private view: EditorView,
	) {
		const heading = element(
			"h2",
			{
				class: "sr-only group/heading",
				id: "footnote-label",
				contenteditable: "false",
			},
			"Footnotes",
		);
		this.contentDOM = element("ol", {});
		this.dom = element(
			"section",
			{ "data-footnotes": "", class: "footnotes" },
			heading,
			this.contentDOM,
		);
		this.refresh();
	}

	private refresh() {
		for (const reference of references.get(this.view) ?? []) reference.render();
	}

	update(next: PmNode) {
		if (next.type !== this.node.type) return false;
		this.node = next;
		this.refresh();
		return true;
	}

	ignoreMutation(mutation: ViewMutationRecord) {
		return (
			mutation.type !== "selection" &&
			!this.contentDOM.contains(mutation.target)
		);
	}
}
