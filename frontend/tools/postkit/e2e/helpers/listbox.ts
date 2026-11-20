import { expect, type Locator, type Page } from "@playwright/test";

export const openListbox = async (page: Page, trigger: Locator) => {
	await trigger.click();
	const listbox = page.getByRole("listbox");
	await expect(listbox.locator("[data-highlighted]")).toBeVisible();
	await listbox.hover();
	await page.mouse.wheel(0, -100_000);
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
