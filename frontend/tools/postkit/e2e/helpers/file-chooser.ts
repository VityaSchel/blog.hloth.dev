import type { FileChooser, Page } from "@playwright/test";

type Armed = typeof window & { __postkitHeldPicks?: number };

const holdPickerCancel = () => {
	const holder = window as Armed;
	if (holder.__postkitHeldPicks === undefined) {
		const click = HTMLInputElement.prototype.click;
		HTMLInputElement.prototype.click = function (this: HTMLInputElement) {
			if (this.type === "file" && (holder.__postkitHeldPicks ?? 0) > 0) {
				holder.__postkitHeldPicks! -= 1;
				this.addEventListener(
					"cancel",
					(event) => event.stopImmediatePropagation(),
					{ capture: true, once: true },
				);
			}
			return click.call(this);
		};
	}
	holder.__postkitHeldPicks = (holder.__postkitHeldPicks ?? 0) + 1;
};

const isFirefox = (page: Page) =>
	page.context().browser()?.browserType().name() === "firefox";

export const armChooser = async (
	page: Page,
): Promise<{ picked: Promise<FileChooser> }> => {
	if (isFirefox(page)) await page.evaluate(holdPickerCancel);
	return { picked: page.waitForEvent("filechooser") };
};
