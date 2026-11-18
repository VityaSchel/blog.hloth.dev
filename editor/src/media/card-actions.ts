export type CardActions = {
	remove: () => boolean;
	retry: () => boolean;
};

const actions = new WeakMap<Element, CardActions>();

export const SLOT = "[data-upload-slot]";
export const UPLOADS_REGION = "uploads";

export const setCardActions = (slot: Element, value: CardActions) =>
	void actions.set(slot, value);

export const cardActionsOf = (slot: Element) => actions.get(slot);

export const cardFocusTarget = (slot: Element) => {
	const region = slot.querySelector<HTMLElement>("[role=region]");
	if (region && region.tabIndex >= 0) return region;
	return slot.querySelector<HTMLElement>("button:not(:disabled)");
};
