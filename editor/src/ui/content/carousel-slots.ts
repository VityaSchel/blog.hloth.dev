import { SLOT } from "../../media/card-actions";

export type SlotPlace = { id: string; at: number };

export const albumSlot = (root: Element) =>
	root.querySelector(":scope > [data-postkit-slot]") ?? root;

export const slotPlaces = (root: Element | null): SlotPlace[] => {
	if (!root) return [];
	const places: SlotPlace[] = [];
	let at = 0;
	for (const child of Array.from(albumSlot(root).children)) {
		if (child.matches("[data-component]")) at += 1;
		else if (child.matches(SLOT))
			places.push({ id: child.getAttribute("data-upload-slot") ?? "", at });
	}
	return places;
};

export const rowsAt = <T extends { at: number }>(
	uploads: T[],
	index: number,
	last: boolean,
) =>
	uploads.filter(
		(upload) => upload.at === index || (last && upload.at > index),
	);
