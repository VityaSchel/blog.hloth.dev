import type { ComponentSpec } from "blog.hloth.dev-shared/src/component-specs";

export const createSlot = (
	dom: HTMLElement,
	spec: ComponentSpec | undefined,
	plain: boolean,
) => {
	if (spec?.content === null) return undefined;
	const slotTag = spec === undefined ? (plain ? null : "div") : spec.slotTag;
	const slot = slotTag === null ? dom : document.createElement(slotTag);
	if (slot !== dom) dom.append(slot);
	slot.dataset.postkitSlot = "";
	return slot;
};

export const pinScrollStart = (slot: HTMLElement) => {
	const observer = new MutationObserver(() => {
		if (slot.scrollLeft !== 0) slot.scrollLeft = 0;
	});
	observer.observe(slot, { childList: true });
	return observer;
};
