import { mount, unmount } from "svelte";
import type { EditorView } from "prosemirror-view";
import { isInlineImage } from "../mdx-doc/schema";
import {
	addPlaceholders,
	placeholderPosition,
	removePlaceholder,
	type PlaceholderRender,
} from "../plugins/upload";
import { rememberUpload } from "./client";
import { forgetUpload, startUpload } from "./uploads.svelte";
import {
	landInlineImage,
	landReplacement,
	type Landing,
} from "./inline-landing";
import InlineUploadSlot from "./InlineUploadSlot.svelte";

const slots = new WeakMap<Node, ReturnType<typeof mount>>();

const visibleSlot = (id: string): PlaceholderRender => ({
	dom: () => {
		const element = document.createElement("span");
		element.contentEditable = "false";
		element.dataset.uploadSlot = id;
		slots.set(
			element,
			mount(InlineUploadSlot, { target: element, props: { id } }),
		);
		return element;
	},
	destroy: (node) => {
		const slot = slots.get(node);
		if (slot) void unmount(slot);
		slots.delete(node);
	},
	side: -1,
});

const hiddenSlot: PlaceholderRender = {
	dom: () => {
		const element = document.createElement("span");
		element.hidden = true;
		return element;
	},
	side: -1,
};

const uploadInto = (
	view: EditorView,
	slug: string,
	file: File,
	at: number,
	slot: (id: string) => PlaceholderRender,
	land: Landing,
) => {
	let placeholder = -1;
	const dismiss = () => {
		removePlaceholder(view, placeholder);
		forgetUpload(upload.id);
	};
	const upload = startUpload(
		slug,
		file,
		(result, settled) => {
			rememberUpload(result, file);
			const end = placeholderPosition(view.state, placeholder);
			removePlaceholder(view, placeholder);
			forgetUpload(settled.id);
			const tr = end === undefined ? null : land(view.state, end, result);
			if (tr) view.dispatch(tr);
		},
		undefined,
		dismiss,
	);
	[placeholder] = addPlaceholders(view, at, [slot(upload.id)]);
	return upload.id;
};

export const insertInlineImage = (
	view: EditorView,
	slug: string,
	file: File,
	at: number,
) => uploadInto(view, slug, file, at, visibleSlot, landInlineImage);

export const replaceInlineImage = (
	view: EditorView,
	slug: string,
	file: File,
	pos: number,
) => {
	const image = view.state.doc.nodeAt(pos);
	if (!isInlineImage(image)) return null;
	return uploadInto(
		view,
		slug,
		file,
		pos + image!.nodeSize,
		() => hiddenSlot,
		landReplacement,
	);
};
