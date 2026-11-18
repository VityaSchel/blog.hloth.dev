import { test, expect, type Locator, type Page } from "@playwright/test";
import { settleFrames } from "./editor";
import { setTheme } from "./visual-pairs";
import { THEMES } from "./visual-shots";

const MAC = process.platform === "darwin";

export const MOD = MAC ? "Meta" : "Control";

export const PARAGRAPH_END = MAC ? "Control+e" : "Control+End";

export const palette = (page: Page) =>
	page.getByRole("dialog", { name: "Insert" });

export const press = async (page: Page, key: string, times = 1) => {
	for (let step = 0; step < times; step += 1) {
		await page.keyboard.press(key);
		await settleFrames(page);
	}
};

type Modes = { slash: string | null; request: unknown };

export const triggerModes = (page: Page): Promise<Modes> =>
	page.evaluate(() => {
		const fields = window.__postkit!.view.state as unknown as Record<
			string,
			{ slash?: { mode: string } | null } | undefined
		>;
		return {
			slash: fields["triggers$"]?.slash?.mode ?? null,
			request: fields["chromeRequest$"] ?? null,
		};
	});

export const activeLabel = (page: Page) =>
	page.evaluate(
		() =>
			document.activeElement?.getAttribute("aria-label") ??
			document.activeElement?.tagName ??
			null,
	);

export const caretOffset = (page: Page) =>
	page.evaluate(
		() => window.__postkit!.view.state.selection.$head.parentOffset,
	);

export const clickRunEnd = async (page: Page, run: string) => {
	const point = await page.evaluate((text) => {
		const root = document.querySelector(".postkit-content")!;
		const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const at = node.textContent!.lastIndexOf(text);
			if (at < 0) continue;
			node.parentElement!.scrollIntoView({ block: "center" });
			const range = document.createRange();
			range.setStart(node, at + text.length - 1);
			range.setEnd(node, at + text.length);
			const box = range.getBoundingClientRect();
			return { x: box.right - 1, y: box.top + box.height / 2 };
		}
		return null;
	}, run);
	expect(point).not.toBeNull();
	await page.mouse.click(point!.x, point!.y);
	await settleFrames(page);
};

export const compose = async (page: Page, text: string) => {
	test.skip(
		page.context().browser()?.browserType().name() !== "chromium",
		"IME composition is only scriptable through Chromium's CDP",
	);
	const session = await page.context().newCDPSession(page);
	for (let length = 1; length <= text.length; length += 1) {
		await session.send("Input.imeSetComposition", {
			text: text.slice(0, length),
			selectionStart: length,
			selectionEnd: length,
		});
		await settleFrames(page);
	}
	await session.send("Input.insertText", { text });
	await settleFrames(page);
	await session.detach();
};

export const shootMenu = async (page: Page, menu: Locator, name: string) => {
	for (const theme of THEMES) {
		await setTheme(page, theme);
		await expect(menu).toBeVisible();
		const box = (await menu.boundingBox())!;
		const top = Math.max(0, box.y - 120);
		const height = page.viewportSize()!.height;
		await page.screenshot({
			path: test.info().outputPath(`${name}-${theme}.png`),
			clip: {
				x: 0,
				y: top,
				width: page.viewportSize()!.width,
				height: Math.min(height - top, box.height + 180),
			},
		});
	}
	await setTheme(page, "light");
};

export const pasteText = (page: Page, text: string) =>
	page.evaluate((value) => {
		const data = new DataTransfer();
		data.setData("text/plain", value);
		const event = new ClipboardEvent("paste", {
			clipboardData: data,
			bubbles: true,
			cancelable: true,
		});
		Object.defineProperty(event, "clipboardData", { value: data });
		window.__postkit!.view.dom.dispatchEvent(event);
	}, text);

type TriggerKind = "slash" | "emoji";

export const runAt = (page: Page, kind: TriggerKind) =>
	page.evaluate((name) => {
		const fields = window.__postkit!.view.state as unknown as Record<
			string,
			Record<string, { at: number } | null> | undefined
		>;
		return fields["triggers$"]?.[name]?.at ?? null;
	}, kind);

export const caretHead = (page: Page) =>
	page.evaluate(() => window.__postkit!.view.state.selection.head);

export const arrowUntil = async (
	page: Page,
	key: "ArrowLeft" | "ArrowRight",
	reached: (head: number) => boolean,
) => {
	for (let step = 0; step < 12 && !reached(await caretHead(page)); step += 1)
		await press(page, key);
	expect(reached(await caretHead(page))).toBe(true);
};

export const undoRun = async (
	page: Page,
	kind: TriggerKind,
	surface: Locator,
) => {
	let steps = 0;
	while ((await runAt(page, kind)) !== null) {
		expect(steps).toBeLessThan(8);
		await press(page, `${MOD}+z`);
		steps += 1;
		if ((await runAt(page, kind)) !== null) await expect(surface).toBeVisible();
	}
	await expect(surface).toHaveCount(0);
	return steps;
};
