import type { Locator, Page } from "@playwright/test";
import path from "node:path";
import { frontendRoot } from "./paths";
import { dropTransfer } from "./media";

export const dropFile = (page: Page, target: Locator, name = "dropped.png") =>
	dropTransfer(
		page,
		target,
		path.join(frontendRoot, "public/favicon-96x96.png"),
		name,
	);

export const dragSelect = async (
	page: Page,
	target: Locator,
	fraction = 0.6,
) => {
	const box = (await target.boundingBox())!;
	await page.mouse.move(box.x + 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * fraction, box.y + box.height / 2, {
		steps: 12,
	});
	await page.mouse.up();
};

export const interceptUploads = async (page: Page) => {
	const seen: string[] = [];
	await page.route("**/_editor/media", async (route) => {
		const body = route.request().postDataBuffer()?.toString("latin1") ?? "";
		seen.push(/filename="([^"]+)"/.exec(body)?.[1] ?? "?");
		await route.fulfill({ json: { status: "error", message: "intercepted" } });
	});
	return seen;
};

export const breakClickChain = async (
	page: Page,
	area: Locator,
	next: { x: number; y: number },
) => {
	const box = (await area.boundingBox())!;
	const left = box.x + 4;
	const right = box.x + box.width - 4;
	const x = next.x - left > right - next.x ? left : right;
	await page.mouse.click(x, next.y);
};
