import { mount, unmount } from "svelte";
import type { Node as PmNode } from "prosemirror-model";
import type {
	Decoration,
	EditorView,
	NodeView,
	ViewMutationRecord,
} from "prosemirror-view";
import CodeLanguage from "../ui/CodeLanguage.svelte";
import { CODE_THEMES } from "blog.hloth.dev-shared/src/code-themes";

const PRE_CLASS = `astro-code astro-code-themes ${CODE_THEMES.light} ${CODE_THEMES.dark}`;

const preStyleOf = (decorations: readonly Decoration[]) =>
	decorations
		.map((decoration) => (decoration.spec as { pre?: string }).pre)
		.find((style) => style !== undefined) ?? "";

export class CodeBlockView implements NodeView {
	dom: HTMLElement;
	contentDOM: HTMLElement;
	private pre: HTMLElement;
	private chip: HTMLElement;
	private select: Record<string, unknown>;
	private props: {
		view: EditorView;
		pos: number;
		version: number;
	};

	constructor(
		private node: PmNode,
		view: EditorView,
		private getPos: () => number | undefined,
		decorations: readonly Decoration[],
	) {
		this.dom = document.createElement("div");
		this.dom.className = "postkit-code";
		this.dom.dataset.postkitFragment = "";
		this.pre = document.createElement("pre");
		this.pre.className = PRE_CLASS;
		this.paint(node, decorations);
		this.contentDOM = document.createElement("code");
		this.contentDOM.spellcheck = false;
		this.pre.append(this.contentDOM);
		this.chip = document.createElement("div");
		this.chip.className = "postkit-code-chip";
		this.chip.contentEditable = "false";
		this.dom.append(this.pre, this.chip);
		this.props = $state({
			view,
			pos: getPos() ?? 0,
			version: 0,
		});
		this.select = mount(CodeLanguage, {
			target: this.chip,
			props: this.props,
		});
	}

	private paint(node: PmNode, decorations: readonly Decoration[]) {
		this.pre.dataset.language = String(node.attrs.lang || "plaintext");
		const style = preStyleOf(decorations);
		if (style) this.pre.setAttribute("style", style);
		else this.pre.removeAttribute("style");
	}

	update(next: PmNode, decorations: readonly Decoration[]) {
		if (next.type !== this.node.type) return false;
		this.node = next;
		this.paint(next, decorations);
		this.props.pos = this.getPos() ?? this.props.pos;
		this.props.version += 1;
		return true;
	}

	stopEvent(event: Event) {
		return event.target instanceof Node && this.chip.contains(event.target);
	}

	ignoreMutation(mutation: ViewMutationRecord) {
		if (mutation.type === "selection") return false;
		return !this.contentDOM.contains(mutation.target);
	}

	destroy() {
		void unmount(this.select);
	}
}
