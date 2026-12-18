import type { Locator, Page } from "@playwright/test";
import path from "node:path";
import { settleFrames } from "./editor";
import { basePort, frontendRoot } from "./paths";

export const SHOT_DIRECTORY = path.join(
	frontendRoot,
	"test-results",
	String(basePort()),
	"upload-states",
);

const WIDTHS = [720, 1280];
const SCHEMES = ["light", "dark"] as const;

export const shootStates = async (
	page: Page,
	name: string,
	target: Locator,
	prepare?: () => Promise<void>,
) => {
	const shots: string[] = [];
	for (const width of WIDTHS)
		for (const colorScheme of SCHEMES) {
			await page.setViewportSize({ width, height: 900 });
			await page.emulateMedia({ colorScheme });
			await target.evaluate((element) =>
				element.scrollIntoView({ block: "center" }),
			);
			await prepare?.();
			await settleFrames(page);
			const file = path.join(
				SHOT_DIRECTORY,
				`${name}-${width}-${colorScheme}.png`,
			);
			await page.screenshot({
				path: file,
				animations: "disabled",
				caret: "hide",
			});
			shots.push(file);
		}
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.emulateMedia({ colorScheme: "light" });
	return shots;
};
