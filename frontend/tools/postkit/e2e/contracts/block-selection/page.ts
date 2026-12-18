import { expect, type Page } from "@playwright/test";
import sharp from "sharp";
import { settleFrames } from "../../helpers/editor";
import { blockState } from "../../helpers/block-selection";
import { caretAt } from "../../helpers/contract-page";
import { press } from "../keys";

export const PIECES = ".postkit-block-selection > .postkit-block-piece";
export const MARQUEE = ".postkit-block-selection > .postkit-marquee-piece";
export const ANNOUNCER = "[data-postkit-announcer]";
export const GUTTER_X = 3;
export const GAP_X = 20;

const BLOCKS = ":is(h2, p, li, blockquote, [data-component])";

export const blockOf = (page: Page, text: string) =>
	page.locator(`.postkit-content ${BLOCKS}`, { hasText: text }).first();

export const boxOf = async (page: Page, text: string) => {
	const block = blockOf(page, text);
	await block.scrollIntoViewIfNeeded();
	return (await block.boundingBox())!;
};

export const texts = async (page: Page) => (await blockState(page)).texts;

export const selectionType = async (page: Page) =>
	(await blockState(page)).type;

export const drag = async (
	page: Page,
	x: number,
	from: number,
	to: number,
	release = true,
) => {
	const inward = x > page.viewportSize()!.width / 2 ? -1 : 1;
	await page.mouse.move(x, from);
	await page.mouse.down();
	await page.mouse.move(x + 12 * inward, (from + to) / 2, { steps: 6 });
	await page.mouse.move(x + 24 * inward, to, { steps: 6 });
	await settleFrames(page);
	if (release) await page.mouse.up();
	await settleFrames(page);
};

export const marqueeOver = async (
	page: Page,
	first = "Second paragraph",
	last = first,
	x = page.viewportSize()!.width - 4,
) => {
	const top = await boxOf(page, first);
	const bottom = await boxOf(page, last);
	await drag(page, x, top.y + 2, bottom.y + bottom.height - 2);
	await expect.poll(() => selectionType(page)).toBe("block");
};

export const enterBlockMode = async (page: Page, caret: string) => {
	await caretAt(page, caret);
	await page.keyboard.press("Escape");
	await settleFrames(page);
	await expect.poll(() => selectionType(page)).toBe("block");
};

export const extend = async (page: Page, id: string, times: number) => {
	for (let step = 0; step < times; step += 1) {
		await press(page, id);
		await settleFrames(page);
	}
};

export const caretOffset = (page: Page) =>
	page.evaluate(() => {
		const { selection } = window.__postkit!.view.state;
		return {
			empty: selection.empty,
			text: selection.$head.parent.textContent,
			offset: selection.$head.parentOffset,
		};
	});

export const textHidden = async (page: Page) =>
	page.evaluate(() =>
		window.__postkit!.view.dom.classList.contains("ProseMirror-hideselection"),
	);

export const selectTextBetween = (page: Page, first: string, last: string) =>
	page.evaluate(
		([from, to]) => {
			const view = window.__postkit!.view;
			const { doc, selection } = view.state;
			let start = -1;
			let end = -1;
			doc.descendants((node, pos) => {
				if (!node.isTextblock) return true;
				if (start < 0 && node.textContent.startsWith(from)) start = pos + 1;
				if (node.textContent.startsWith(to)) end = pos + 1 + node.content.size;
				return false;
			});
			const Text = selection.constructor as unknown as {
				create: (d: typeof doc, a: number, b: number) => typeof selection;
			};
			view.dispatch(view.state.tr.setSelection(Text.create(doc, start, end)));
			view.focus();
		},
		[first, last] as const,
	);

export const announced = (page: Page) =>
	page.locator(ANNOUNCER).first().textContent();

const colorKey = (r: number, g: number, b: number) =>
	`${r >> 2},${g >> 2},${b >> 2}`;

export const colorShares = async (png: Buffer) => {
	const { data, info } = await sharp(png)
		.removeAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	const counts = new Map<string, number>();
	const total = info.width * info.height;
	for (let i = 0; i < total * 3; i += 3) {
		const key = colorKey(data[i], data[i + 1], data[i + 2]);
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	const ranked = [...counts].sort((a, b) => b[1] - a[1]).map(([key]) => key);
	const share = (key: string) => (counts.get(key) ?? 0) / total;
	return {
		top: ranked[0],
		share,
		topNew: (base: { share: (key: string) => number }) =>
			ranked.find((key) => base.share(key) < 0.001 && share(key) > 0.02),
	};
};
