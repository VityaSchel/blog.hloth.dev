import { mount, unmount } from "svelte";
import UploadCard from "./UploadCard.svelte";
import type { EditorView } from "prosemirror-view";
import type { PlaceholderRender } from "../plugins/upload";
import { canCancel, canRetry } from "./machine";
import { cancelUpload, retryUpload, uploadOf } from "./uploads.svelte";
import { setCardActions, UPLOADS_REGION } from "./card-actions";

export type CardLayout = "block" | "tile";

const cards = new WeakMap<Node, ReturnType<typeof mount>>();

const keyActions = (upload: string, ondismiss: () => void) => ({
	remove: () => {
		const state = uploadOf(upload)?.state;
		if (!state) return false;
		if (canCancel(state)) cancelUpload(upload, ondismiss);
		else if (
			state.phase === "failed" ||
			(state.phase === "canceling" && state.slow)
		)
			ondismiss();
		else return false;
		return true;
	},
	retry: () => {
		const state = uploadOf(upload)?.state;
		if (!state || !canRetry(state)) return false;
		retryUpload(upload);
		return true;
	},
});

export const uploadCard = (
	upload: string,
	layout: CardLayout,
	ondismiss: () => void,
): PlaceholderRender => ({
	dom: () => {
		const element = document.createElement("div");
		element.contentEditable = "false";
		element.dataset.uploadSlot = upload;
		element.className = layout === "tile" ? "flex-none" : "";
		element.dataset.focusRegion = UPLOADS_REGION;
		setCardActions(element, keyActions(upload, ondismiss));
		cards.set(
			element,
			mount(UploadCard, {
				target: element,
				props: { id: upload, layout, ondismiss },
			}),
		);
		return element;
	},
	destroy: (node) => {
		const card = cards.get(node);
		if (card) void unmount(card);
		cards.delete(node);
	},
});

export const revealTile = (view: EditorView, id: string) =>
	requestAnimationFrame(() =>
		view.dom
			.querySelector(`[data-upload-slot="${CSS.escape(id)}"]`)
			?.scrollIntoView({ block: "nearest", inline: "nearest" }),
	);
