import { expect, type Locator, type Page } from "@playwright/test";
import { caretToLineEnd, hoverBlock, placeCaret, toolbar } from "./editor";

export const second = (page: Page) =>
	page.locator(".postkit-content p", { hasText: "Second paragraph" });

export const fox = (page: Page) =>
	page.locator(".postkit-content p", { hasText: "quick brown fox" });

export const appendParagraph = async (page: Page) => {
	await placeCaret(page, page.locator(".postkit-content p").last());
	await caretToLineEnd(page);
	await page.keyboard.press("Enter");
};

export const openPalette = async (page: Page) => {
	const menu = await openBlockMenu(page);
	await menu.getByRole("menuitem", { name: "Insert below" }).click();
	const palette = page.getByRole("dialog", { name: "Insert" });
	await expect(palette).toBeVisible();
	return palette;
};

export const openBlockMenu = async (page: Page) => {
	await hoverBlock(page, second(page));
	await page.getByRole("button", { name: "Block actions" }).click();
	const menu = page.getByRole("menu", { name: "Block actions" });
	await expect(menu).toBeVisible();
	return menu;
};

export const MENU_ITEM = '[role="menuitemradio"], [role="menuitem"]';

export const openSubmenu = async (page: Page) => {
	await page.getByRole("menuitem", { name: "Turn into" }).hover();
	const submenu = page.getByRole("menu", { name: "Turn into" });
	await expect(submenu).toBeVisible();
	return submenu;
};

export const closeSubmenu = async (page: Page, submenu: Locator) => {
	await page.keyboard.press("Escape");
	await expect(submenu).toHaveCount(0);
};

export const viewFocused = (page: Page) =>
	page.evaluate(() => window.__postkit!.view.hasFocus());

export const openToolbarMenu = async (
	page: Page,
	name: string,
	role: "menu" | "dialog" = "menu",
) => {
	await toolbar(page).getByRole("button", { name }).click();
	const surface = page.getByRole(role, { name });
	await expect(surface).toBeVisible();
	return surface;
};

export const escape = async (page: Page, surface: Locator) => {
	await expect(async () => {
		if (await surface.count()) await page.keyboard.press("Escape");
		await expect(surface).toHaveCount(0, { timeout: 1000 });
	}).toPass({ timeout: 10_000 });
	await expect
		.poll(() =>
			page.evaluate(() => getComputedStyle(document.body).pointerEvents),
		)
		.toBe("auto");
};

export const openLink = (page: Page) => openToolbarMenu(page, "Link", "dialog");

export const openDialog = async (
	page: Page,
	trigger: Locator,
	name: string,
) => {
	await trigger.click();
	const dialog = page.getByRole("dialog", { name, exact: true });
	await expect(dialog).toBeVisible();
	return dialog;
};

export const openHeaderSurface = (page: Page, button: string, name: string) =>
	openDialog(page, page.getByRole("button", { name: button }), name);

export const openListbox = async (page: Page, trigger: Locator) => {
	await trigger.click();
	const listbox = page.getByRole("listbox");
	await expect(listbox).toBeVisible();
	await listbox.evaluate(
		(element) =>
			new Promise((resolve) =>
				requestAnimationFrame(() => {
					for (const node of [
						element,
						...Array.from(element.querySelectorAll("*")),
					])
						if (node.scrollHeight > node.clientHeight) node.scrollTop = 0;
					requestAnimationFrame(resolve);
				}),
			),
	);
	return listbox;
};

export const showSlowSave = async (
	page: Page,
	place = (target: Page) => fox(target).click(),
) => {
	await page.route("**/_editor/save", async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 2500));
		await route.continue().catch(() => undefined);
	});
	await place(page);
	await page.keyboard.type(" slow");
	const status = page.locator(".postkit-status.is-visible", {
		hasText: "Saving…",
	});
	await expect(status).toBeVisible();
	return status;
};

export const FOOTNOTES = ".postkit-content section[data-footnotes]";

export const surfaceClash = (surface: Locator, root: string) =>
	surface.evaluate((element, css) => {
		const box = element.getBoundingClientRect();
		const scope = document.querySelector(css);
		const covered: string[] = [];
		const obscured: string[] = [];
		const walker = document.createTreeWalker(
			scope ?? document.body,
			NodeFilter.SHOW_TEXT,
		);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const text = node.textContent?.trim();
			if (!scope || !text || node.parentElement?.closest(".sr-only")) continue;
			const range = document.createRange();
			range.selectNodeContents(node);
			for (const rect of Array.from(range.getClientRects())) {
				if (rect.width <= 1 || rect.height <= 1) continue;
				if (
					rect.right > box.left &&
					rect.left < box.right &&
					rect.bottom > box.top &&
					rect.top < box.bottom
				)
					covered.push(text.slice(0, 24));
				const points = [
					[rect.left + 1, rect.top + 1],
					[rect.right - 1, rect.top + 1],
					[(rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2],
					[rect.left + 1, rect.bottom - 1],
					[rect.right - 1, rect.bottom - 1],
				];
				for (const [x, y] of points) {
					const hit = document.elementFromPoint(x, y);
					if (hit && element.contains(hit))
						obscured.push(
							`${text.slice(0, 12)}@${Math.round(x)},${Math.round(y)}`,
						);
				}
			}
		}
		for (const item of Array.from(scope?.querySelectorAll("ol > li") ?? [])) {
			const list = item.parentElement!.getBoundingClientRect();
			const line = document.createRange();
			line.selectNodeContents(item);
			const first = line.getClientRects()[0];
			if (!first) continue;
			const marker = {
				left: list.left,
				right: item.getBoundingClientRect().left,
				top: first.top,
				bottom: first.bottom,
			};
			if (
				marker.right > box.left &&
				marker.left < box.right &&
				marker.bottom > box.top &&
				marker.top < box.bottom
			)
				covered.push(
					`marker ${Array.from(item.parentElement!.children).indexOf(item) + 1}`,
				);
		}
		const hidden: string[] = [];
		for (const fx of [0.1, 0.5, 0.9])
			for (const fy of [0.25, 0.5, 0.75]) {
				const x = box.left + box.width * fx;
				const y = box.top + box.height * fy;
				const hit = document.elementFromPoint(x, y);
				if (!hit || !element.contains(hit))
					hidden.push(`${Math.round(x)},${Math.round(y)} ${hit?.tagName}`);
			}
		return { covered, obscured, hidden };
	}, root);
