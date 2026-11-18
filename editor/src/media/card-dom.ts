import { mount, unmount } from "svelte";
import UploadCard from "./UploadCard.svelte";
import type { PlaceholderRender } from "../plugins/upload";

export type CardLayout = "block" | "tile";

const cards = new WeakMap<Node, ReturnType<typeof mount>>();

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
