import type { Page, TestInfo } from "@playwright/test";
import { settleFrames } from "./editor";
import { resizeAll } from "./parity-lines";

export const PIKE_TEXT = "share memory by communicating";

export const quoteLinesAt = (page: Page, width: number | null) =>
	page.evaluate(
		({ width, text }) => {
			const quote = Array.from(document.querySelectorAll("blockquote")).find(
				(element) => element.textContent?.includes(text),
			) as HTMLElement | undefined;
			if (!quote) throw new Error("no quote");
			quote.style.width = width === null ? "" : `${width}px`;
			quote.style.boxSizing = width === null ? "" : "content-box";
			const range = document.createRange();
			return Array.from(quote.children).map((paragraph) => {
				const style = getComputedStyle(paragraph);
				const box = paragraph.getBoundingClientRect();
				const bands: [number, number][] = [];
				const walker = document.createTreeWalker(
					paragraph,
					NodeFilter.SHOW_TEXT,
				);
				for (let node = walker.nextNode(); node; node = walker.nextNode()) {
					range.selectNodeContents(node);
					for (const rect of Array.from(range.getClientRects())) {
						if (rect.width < 0.5 || rect.height < 0.5) continue;
						const middle = (rect.top + rect.bottom) / 2;
						const band = bands.find(
							([top, bottom]) => middle > top && middle < bottom,
						);
						if (band) band[1] = Math.max(band[1], rect.bottom);
						else bands.push([rect.top, rect.bottom]);
					}
				}
				const last = Math.max(...bands.map(([, bottom]) => bottom));
				const trailing =
					box.bottom - Number.parseFloat(style.paddingBottom) - last;
				return {
					bands: bands.length,
					trailing: trailing > Number.parseFloat(style.fontSize) / 2,
					height: Math.round(box.height),
					width: Math.round(box.width),
				};
			});
		},
		{ width, text: PIKE_TEXT },
	);

const VIEWPORTS = [
	...Array.from({ length: 401 }, (_, index) => 360 + index),
	768,
	1280,
];

const same = (a: unknown, b: unknown) =>
	JSON.stringify(a) === JSON.stringify(b);

export const quoteSweep = async (page: Page, reader: Page) => {
	const natural: string[] = [];
	for (const width of VIEWPORTS) {
		await Promise.all(
			[page, reader].map((target) =>
				target.setViewportSize({ width, height: 900 }),
			),
		);
		const [editor, rendered] = await Promise.all([
			quoteLinesAt(page, null),
			quoteLinesAt(reader, null),
		]);
		if (!same(editor, rendered))
			natural.push(
				`${width}px: editor ${JSON.stringify(editor)} ≠ page ${JSON.stringify(rendered)}`,
			);
	}
	await page.setViewportSize({ width: 1280, height: 900 });
	const orphans: number[] = [];
	const residual: number[] = [];
	for (let width = 240; width <= 648; width += 2) {
		const [editor, rendered] = await Promise.all([
			quoteLinesAt(page, width),
			quoteLinesAt(reader, width),
		]);
		if (editor.some((paragraph) => paragraph.trailing)) orphans.push(width);
		if (!same(editor, rendered)) residual.push(width);
	}
	return { natural, orphans, residual };
};

const PIKE_QUOTE = `blockquote:has-text("${PIKE_TEXT}")`;

export const pikeShots = async (
	page: Page,
	reader: Page,
	info: TestInfo,
	scheme: string,
) => {
	const issues: string[] = [];
	for (const width of [694, 720, 1280, 1600]) {
		await resizeAll([page, reader], width);
		for (const [name, target, root] of [
			["editor", page, ".postkit-content"],
			["page", reader, ".article-content:not([data-postkit])"],
		] as const) {
			const quote = target.locator(`${root} ${PIKE_QUOTE}`).first();
			await quote.scrollIntoViewIfNeeded();
			await settleFrames(target);
			await quote.screenshot({
				path: info.outputPath(`pike-${width}-${scheme}-${name}.png`),
				caret: "hide",
			});
		}
		const [editor, rendered] = await Promise.all([
			quoteLinesAt(page, null),
			quoteLinesAt(reader, null),
		]);
		if (editor.some((paragraph) => paragraph.trailing))
			issues.push(`${width}px: glyph alone on a line`);
		if (!same(editor, rendered))
			issues.push(
				`${width}px: editor ${JSON.stringify(editor)} ≠ page ${JSON.stringify(rendered)}`,
			);
	}
	return issues;
};
