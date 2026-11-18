import { expect, type Page } from "@playwright/test";
import { settleFrames, snapshot } from "./editor";
import { caretInChrome, chromePoint, wordPoint } from "./components";

export const PAYWALL_BLOCK =
	'<Attachments>\n\t<RichLink url="https://example.org" />\n</Attachments>\n\n';

export const paywall = (page: Page) =>
	page.locator('.postkit-content [data-component="Attachments"] h6').last();

export const paywallRoot = (page: Page) =>
	page.locator('.postkit-content [data-component="Attachments"]').first();

export const componentRange = (page: Page, name: string, text = "") =>
	page.evaluate(
		([component, needle]) => {
			let range = { from: -1, to: -1 };
			window.__postkit!.view.state.doc.descendants((node, pos) => {
				if (range.from >= 0) return false;
				if (
					node.isBlock &&
					node.attrs.name === component &&
					node.textContent.includes(needle)
				)
					range = { from: pos, to: pos + node.nodeSize };
				return true;
			});
			return range;
		},
		[name, text] as const,
	);

export const selectPaywall = async (page: Page) => {
	const target = paywall(page);
	await target.scrollIntoViewIfNeeded();
	const point = await wordPoint(target, "files");
	expect(point).not.toBeNull();
	await page.mouse.click(point!.x, point!.y);
	await settleFrames(page);
	expect(await caretInChrome(page)).toBe(false);
	const range = await componentRange(page, "Attachments");
	expect((await snapshot(page)).selection).toEqual({ type: "node", ...range });
	return range;
};

export const NO_OP_SHORTCUTS = [
	"Shift+Enter",
	"ControlOrMeta+b",
	"ControlOrMeta+i",
	"ControlOrMeta+e",
	"ControlOrMeta+k",
	"ControlOrMeta+u",
	"ControlOrMeta+Shift+x",
	"ControlOrMeta+Shift+s",
	"ControlOrMeta+Shift+h",
	"ControlOrMeta+Alt+0",
	"ControlOrMeta+Alt+2",
	"ControlOrMeta+Shift+z",
	"ControlOrMeta+Backspace",
	"Alt+Delete",
];

export const pressAll = async (page: Page, keys: string[]) => {
	for (const key of keys) {
		await page.keyboard.press(key);
		await settleFrames(page);
	}
};

export const SLOTS = [
	{ label: "Callout body", css: '[data-component="Callout"]', text: "Thrtant" },
	{
		label: "Nested callout body",
		css: '[data-component="Callout"] [data-component="Callout"]',
		text: "CHANGE",
	},
	{ label: "Image caption", css: '[data-component="Image"]', text: "1" },
];

export const expectRichLinkCard = async (page: Page, text: string) => {
	const link = page.locator('.postkit-content [data-component="RichLink"]');
	await link.scrollIntoViewIfNeeded();
	const card = link.locator('[contenteditable="false"]');
	await expect(card).toHaveCount(1);
	await expect(card).toContainText(text);
	expect((await card.boundingBox())!.height).toBeGreaterThan(40);
	const spot = await chromePoint(link);
	expect(spot).not.toBeNull();
	await page.mouse.click(spot.x, spot.y);
	await settleFrames(page);
	expect(await caretInChrome(page)).toBe(false);
	expect((await snapshot(page)).selection.type).toBe("node");
	return link;
};
