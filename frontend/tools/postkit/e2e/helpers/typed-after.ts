import type { Page } from "@playwright/test";

export const typedAfterComponent = (page: Page) =>
	page.evaluate(() => {
		const { selection } = window.__postkit!.view.state;
		const { $from, empty } = selection;
		if (!empty || $from.depth === 0 || $from.parent.type.name !== "paragraph")
			return null;
		const index = $from.index(-1);
		const before = index > 0 ? $from.node(-1).child(index - 1) : null;
		const name = String(before?.attrs.name ?? "");
		return /^[A-Z]/.test(name)
			? { component: name, text: $from.parent.textContent }
			: null;
	});

export const hashAfterFrame = (page: Page) =>
	page.evaluate(
		() =>
			new Promise<string>((resolve) =>
				requestAnimationFrame(() => resolve(window.__postkit!.snapshot().hash)),
			),
	);

export const undoTypedAfter = async (
	page: Page,
	text: string,
	hash: string,
) => {
	const typed = await typedAfterComponent(page);
	if (typed?.text !== text) return false;
	for (let undo = 0; undo < text.length; undo += 1) {
		await page.keyboard.press("ControlOrMeta+z");
		if ((await hashAfterFrame(page)) === hash) return true;
	}
	return false;
};

export const leaveComponent = (page: Page) =>
	page.evaluate(() => {
		const view = window.__postkit!.view;
		const { selection, doc } = view.state;
		if ((selection.toJSON() as { type: string }).type !== "node") return;
		const base = Object.getPrototypeOf(selection.constructor) as {
			near: (position: unknown) => typeof selection;
		};
		view.dispatch(
			view.state.tr.setSelection(base.near(doc.resolve(selection.to))),
		);
	});

export const restAtStart = (page: Page) =>
	page.evaluate(() => {
		const view = window.__postkit!.view;
		const base = Object.getPrototypeOf(view.state.selection.constructor) as {
			atStart: (doc: unknown) => typeof view.state.selection;
		};
		view.dispatch(view.state.tr.setSelection(base.atStart(view.state.doc)));
	});
