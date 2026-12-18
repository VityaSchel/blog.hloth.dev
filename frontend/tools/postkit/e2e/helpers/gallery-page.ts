import { expect, type Page } from "@playwright/test";
import type {
	Theme,
	Width,
} from "blog.hloth.dev-editor/src/gallery/registry.ts";
import { FLOATING, type Box } from "./invariant-types";

export const GALLERY_TIME = "2026-01-15T10:00:00Z";
export const GALLERY_HEIGHT = 900;
const PAD = 16;

export const storyUrl = (id: string, state: string, theme: Theme) =>
	`/_editor/gallery/${id}?state=${encodeURIComponent(state)}&theme=${theme}&delay=0&freeze=1`;

const clocked = new WeakSet<Page>();
const held = new WeakSet<Page>();

export const holdMouse = (page: Page) => held.add(page);

export const releaseMouse = async (page: Page) => {
	if (held.delete(page)) await page.mouse.up();
};

export const openStory = async (
	page: Page,
	id: string,
	state: string,
	theme: Theme,
) => {
	await releaseMouse(page);
	if (!clocked.has(page)) {
		await page.clock.install({ time: GALLERY_TIME });
		await page.clock.setFixedTime(GALLERY_TIME);
	}
	clocked.add(page);
	await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
	await page.goto(storyUrl(id, state, theme));
	await page.waitForFunction(() => window.__gallery?.mounted() === true);
};

export const tickClock = async (page: Page, ms: number) => {
	const now = await page.evaluate(() => Date.now());
	await page.clock.setFixedTime(now + ms);
	await page.clock.runFor(ms);
};

export const resize = (page: Page, width: Width) =>
	page.setViewportSize({ width, height: GALLERY_HEIGHT });

export const settle = async (page: Page) => {
	const report = await page.evaluate(() => window.__gallery!.ready());
	expect(report.ok, `gallery not ready: ${JSON.stringify(report)}`).toBe(true);
};

export const switchTheme = async (page: Page, theme: Theme) => {
	await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
	await page.evaluate((value) => window.__gallery!.setTheme(value), theme);
};

export const showState = async (page: Page, state: string) => {
	await page.mouse.move(1, 1);
	await page.evaluate((name) => window.__gallery!.setState(name), state);
};

export const captureBox = async (page: Page, selectors: string[]) => {
	const box = await page.evaluate(
		([list, floating]) => {
			const visible = (element: Element) => {
				const rect = element.getBoundingClientRect();
				return rect.width > 0 && rect.height > 0;
			};
			const roots = list.flatMap((selector) =>
				Array.from(document.querySelectorAll(selector)),
			);
			const nested = roots.flatMap((root) =>
				root.matches("[data-gallery-capture]")
					? Array.from(root.querySelectorAll("*"))
					: [],
			);
			const surfaces = Array.from(document.querySelectorAll(floating));
			const rects = [...roots, ...nested, ...surfaces]
				.filter(visible)
				.map((element) => element.getBoundingClientRect());
			if (!rects.length) return null;
			return {
				left: Math.min(...rects.map((rect) => rect.left)),
				top: Math.min(...rects.map((rect) => rect.top)),
				right: Math.max(...rects.map((rect) => rect.right)),
				bottom: Math.max(...rects.map((rect) => rect.bottom)),
			};
		},
		[selectors, FLOATING] as const,
	);
	expect(box, `nothing visible for ${selectors.join(", ")}`).not.toBeNull();
	return box as Box;
};

export const clipOf = (box: Box, width: number) => {
	const left = Math.max(0, Math.floor(box.left - PAD));
	const top = Math.max(0, Math.floor(box.top - PAD));
	const right = Math.min(width, Math.ceil(box.right + PAD));
	const bottom = Math.min(GALLERY_HEIGHT, Math.ceil(box.bottom + PAD));
	return { x: left, y: top, width: right - left, height: bottom - top };
};
