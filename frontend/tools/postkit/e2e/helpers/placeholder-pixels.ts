import type { Locator, Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { frontendRoot } from "./paths";
import { settleAnimations } from "./settle";

const placeholderShots = path.join(
	frontendRoot,
	"test-results",
	"placeholders",
);

const centered = async (page: Page, target: Locator, height: number) => {
	for (let attempt = 0; ; attempt += 1) {
		await target.evaluate((element) =>
			element.scrollIntoView({ block: "center" }),
		);
		await settleAnimations(page);
		const box = (await target.boundingBox())!;
		if ((box.y >= 0 && box.y + box.height <= height) || attempt === 8)
			return box;
	}
};

export const shootPlaceholder = async (
	page: Page,
	target: Locator,
	file: string,
) => {
	await mkdir(placeholderShots, { recursive: true });
	await page.mouse.move(2, 2);
	const viewport = page.viewportSize()!;
	const box = await centered(page, target, viewport.height);
	const y = Math.max(0, box.y - 48);
	const output = path.join(placeholderShots, file);
	await page.screenshot({
		path: output,
		animations: "disabled",
		caret: "hide",
		clip: {
			x: 0,
			y,
			width: viewport.width,
			height: Math.min(viewport.height - y, box.height + 96),
		},
	});
	return output;
};
