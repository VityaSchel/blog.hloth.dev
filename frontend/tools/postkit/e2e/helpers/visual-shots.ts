import type { Page } from "@playwright/test";
import { scrollThrough, settleFrames } from "./editor";
import { hydrateIslands } from "./hydrate";
import { decodeImages } from "./layout-settle";

export const VISUAL_WIDTHS = (process.env.E2E_VISUAL_WIDTHS ?? "720,1280,1600")
	.split(",")
	.map(Number);
export const VISUAL_HEIGHT = 900;
export const VISUAL_SCALE = 2;
export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const eachTheme = async (
	page: Page,
	run: (theme: Theme) => Promise<void>,
) => {
	try {
		for (const theme of THEMES) {
			await page.emulateMedia({ colorScheme: theme });
			await settleFrames(page);
			await run(theme);
		}
	} finally {
		await page.emulateMedia({ colorScheme: "light" });
	}
};

export type BlockBox = {
	label: string;
	text: string;
	x: number;
	y: number;
	width: number;
	height: number;
	editorOnly: boolean;
};

export const EDITOR_ROOT = ".postkit-content";
export const PAGE_ROOT = ".article-content:not([data-postkit])";

const QUIET = `
.postkit-chrome, [data-postkit-handle], .postkit-code-chip, .postkit-status,
[data-sonner-toaster], .ProseMirror-gapcursor, [data-visual-quiet] { visibility: hidden !important; }
* { caret-color: transparent !important; }
*, *::before, *::after { animation-play-state: paused !important; transition: none !important; }
`;

const settleMedia = async (page: Page) => {
	await page.evaluate(() => {
		for (const video of Array.from(document.querySelectorAll("video"))) {
			video.pause();
			video.currentTime = 0;
		}
	});
	await decodeImages(page);
};

const hideFloating = (page: Page, root: string) =>
	page.evaluate((selector) => {
		const content = document.querySelector(selector);
		for (const element of Array.from(document.body.querySelectorAll("*"))) {
			if (content?.contains(element) || element.contains(content)) continue;
			const { position } = getComputedStyle(element);
			if (position === "fixed" || position === "sticky")
				element.setAttribute("data-visual-quiet", "");
		}
	}, root);

export const quietSurface = async (page: Page, editor: boolean) => {
	await page.addStyleTag({ content: QUIET });
	if (editor) await scrollThrough(page);
	else await hydrateIslands(page);
	await hideFloating(page, editor ? EDITOR_ROOT : PAGE_ROOT);
	await settleMedia(page);
	await page.mouse.move(1, VISUAL_HEIGHT - 1);
	await page.evaluate(() => {
		(document.activeElement as HTMLElement | null)?.blur();
		window.getSelection()?.removeAllRanges();
	});
	await settleFrames(page);
};

export const blockBoxes = (page: Page, root: string): Promise<BlockBox[]> =>
	page.evaluate((selector) => {
		const host = document.querySelector(selector);
		if (!host) throw new Error(`no ${selector}`);
		const rects = (element: Element): DOMRect[] => {
			if (getComputedStyle(element).display !== "contents")
				return [element.getBoundingClientRect()];
			return Array.from(element.childNodes).flatMap((child) => {
				if (child instanceof Element) return rects(child);
				const range = document.createRange();
				range.selectNode(child);
				return Array.from(range.getClientRects());
			});
		};
		return Array.from(host.children)
			.filter((element) => !element.matches("script, style, template, br"))
			.map((element) => {
				const boxes = rects(element).filter(
					(rect) => rect.width > 0 && rect.height > 0,
				);
				const left = Math.min(...boxes.map((rect) => rect.left));
				const top = Math.min(...boxes.map((rect) => rect.top));
				const right = Math.max(...boxes.map((rect) => rect.right));
				const bottom = Math.max(...boxes.map((rect) => rect.bottom));
				const component = element.getAttribute("data-component");
				const text = ((element as HTMLElement).innerText ?? "").replace(
					/[\s#]/g,
					"",
				);
				return {
					label: `${element.tagName.toLowerCase()}${component ? `[${component}]` : ""} ${text.slice(0, 24)}`,
					text,
					x: left + window.scrollX,
					y: top + window.scrollY,
					width: boxes.length ? right - left : 0,
					height: boxes.length ? bottom - top : 0,
					editorOnly: Boolean(
						element.matches(".postkit-placeholder, .postkit-opaque") ||
							element.querySelector(".postkit-placeholder, .postkit-opaque"),
					),
				};
			})
			.filter((box) => box.width > 0 && box.height > 0);
	}, root);
