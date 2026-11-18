import type { Locator } from "@playwright/test";

export const handleOwns = (block: Locator) =>
	block.evaluate((element) => {
		const handle = document.querySelector<HTMLElement>("[data-postkit-handle]");
		if (!handle) return false;
		const owner = window.__postkit!.view.nodeDOM(
			Number(handle.dataset.postkitHandle),
		);
		return (
			owner instanceof Node &&
			(owner === element || owner.contains(element) || element.contains(owner))
		);
	});
