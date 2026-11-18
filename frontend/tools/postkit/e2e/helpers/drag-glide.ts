import type { Page } from "@playwright/test";
import type { Point } from "./components";
import { nextFrame } from "./settle";

export const glide = async (
	page: Page,
	from: Point,
	to: Point,
	steps: number,
	paced: boolean,
) => {
	if (!paced) return page.mouse.move(to.x, to.y, { steps });
	for (let step = 1; step <= steps; step += 1) {
		const share = step / steps;
		await page.mouse.move(
			from.x + (to.x - from.x) * share,
			from.y + (to.y - from.y) * share,
		);
		await nextFrame(page);
	}
};
