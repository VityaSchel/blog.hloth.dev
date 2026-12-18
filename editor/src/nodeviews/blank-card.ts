import type { Node as PmNode } from "prosemirror-model";
import type { EditorView, ViewMutationRecord } from "prosemirror-view";
import type { Component } from "svelte";
import ContentEmpty, {
	type BlankDrag,
} from "../ui/content/ContentEmpty.svelte";
import { mountView, type MountedView } from "./mount-view";
import { blankCopy, type BlankCopy } from "./states";
import { dropHint } from "./blank-drop";
import { applyUrl, runAction } from "./blank-actions";
import { openSettings, registerCard, selectAt } from "./blank-registry";

type CardExports = {
	setSelected: (selected: boolean) => void;
	setDrag: (drag: BlankDrag | null) => void;
	run: () => void;
};

const DRAG = ["dragenter", "dragover", "dragleave", "drop"] as const;

export class BlankCard {
	private mounted: MountedView<CardExports> | null = null;
	private copy: BlankCopy | null = null;
	private selected = false;

	constructor(
		private dom: HTMLElement,
		private view: EditorView,
		private getPos: () => number | undefined,
	) {
		registerCard(dom, { run: () => this.mounted?.exports.run() });
		for (const type of DRAG) dom.addEventListener(type, this.drag);
	}

	private parentName() {
		const pos = this.getPos();
		if (pos === undefined) return undefined;
		return String(this.view.state.doc.resolve(pos).parent.attrs.name ?? "");
	}

	private at = (run: (pos: number) => void) => () => {
		const pos = this.getPos();
		if (pos !== undefined) run(pos);
	};

	show(node: PmNode, slot: HTMLElement | undefined) {
		const copy = blankCopy(node, this.parentName());
		if (!copy) return this.hide();
		this.dom.classList.add("is-blank");
		if (this.mounted && JSON.stringify(copy) === JSON.stringify(this.copy))
			return true;
		this.mounted?.destroy();
		this.copy = copy;
		this.mounted = mountView<CardExports>(
			ContentEmpty as unknown as Component<never>,
			{
				copy,
				selected: this.selected,
				onaction: this.at((pos) => runAction(this.view, pos, copy)),
				onurl: (url: string, settings: boolean) =>
					this.at((pos) => applyUrl(this.view, pos, copy, url, settings))(),
				onsettings: this.at((pos) => openSettings(this.view, pos)),
				onleave: this.at((pos) => selectAt(this.view, pos)),
			},
			{ className: "postkit-blank-view" },
		);
		const keep = slot && slot !== this.dom ? [slot] : [];
		this.dom.replaceChildren(...keep, this.mounted.host);
		return true;
	}

	hide() {
		this.dom.classList.remove("is-blank");
		this.mounted?.destroy();
		this.mounted = null;
		this.copy = null;
		return false;
	}

	get active() {
		return this.mounted !== null;
	}

	select(selected: boolean) {
		this.selected = selected;
		this.mounted?.exports.setSelected(selected);
	}

	private drag = (event: DragEvent) => {
		if (!this.mounted || !this.copy) return;
		const leaving =
			event.type === "drop" ||
			(event.type === "dragleave" &&
				!this.dom.contains(event.relatedTarget as Node | null));
		if (leaving) return this.mounted.exports.setDrag(null);
		if (event.type !== "dragenter") return;
		const items = Array.from(event.dataTransfer?.items ?? []);
		this.mounted.exports.setDrag(dropHint(items, this.copy));
	};

	stopEvent(event: Event) {
		return this.mounted?.stopEvent(event) ?? false;
	}

	ignoreMutation(mutation: ViewMutationRecord) {
		return this.mounted?.ignoreMutation(mutation) ?? false;
	}

	destroy() {
		for (const type of DRAG) this.dom.removeEventListener(type, this.drag);
		this.hide();
	}
}
