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

const USER_SCROLL = ["wheel", "pointerdown", "touchstart"] as const;
const PIN_FRAMES = 2;

export type ScrollPin = { disconnect: () => void };

export const pinScrollStart = (slot: HTMLElement): ScrollPin => {
	let held = true;
	let scrolledByUser = false;
	const release = () => {
		scrolledByUser = true;
		held = false;
	};
	const pin = () => {
		if (held && slot.scrollLeft !== 0) slot.scrollLeft = 0;
	};
	const pinSoon = (frames = PIN_FRAMES) => {
		pin();
		if (held && frames > 0) requestAnimationFrame(() => pinSoon(frames - 1));
	};
	const resize = new ResizeObserver(() => pinSoon());
	const watchChildren = () => {
		resize.disconnect();
		resize.observe(slot);
		for (const child of slot.children) resize.observe(child);
	};
	const observer = new MutationObserver((records) => {
		const shown = slot.querySelector(
			":scope > .is-selected, :scope > [data-upload-slot]",
		);
		held = !shown && !scrolledByUser;
		if (records.some((record) => record.type === "childList")) watchChildren();
		pinSoon();
	});
	observer.observe(slot, {
		childList: true,
		subtree: true,
		attributeFilter: ["class", "src", "srcset"],
	});
	watchChildren();
	const onload = () => pinSoon();
	slot.addEventListener("load", onload, true);
	slot.addEventListener("scroll", pin, { passive: true });
	for (const type of USER_SCROLL)
		slot.addEventListener(type, release, { passive: true });
	return {
		disconnect: () => {
			observer.disconnect();
			resize.disconnect();
			slot.removeEventListener("load", onload, true);
			slot.removeEventListener("scroll", pin);
			for (const type of USER_SCROLL) slot.removeEventListener(type, release);
		},
	};
};
