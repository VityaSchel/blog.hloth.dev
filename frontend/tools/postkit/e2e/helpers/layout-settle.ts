import { expect, type Locator, type Page } from "@playwright/test";
import { settleFrames } from "./editor";

const LOAD_REACH = 1000;

const layoutState = (page: Page) =>
	page.evaluate(async (reach) => {
		const content = document.querySelector(".postkit-content");
		const images = Array.from(content?.querySelectorAll("img") ?? []);
		const near = images.filter((image) => {
			const box = image.getBoundingClientRect();
			return (
				!image.complete && box.bottom > -reach && box.top < innerHeight + reach
			);
		});
		const eager = near.filter((image) => image.loading !== "lazy");
		const lazy = near.filter((image) => image.loading === "lazy");
		const shown = await new Promise<number>((resolve) => {
			if (!lazy.length) return resolve(0);
			const observer = new IntersectionObserver((entries) => {
				observer.disconnect();
				resolve(entries.filter((entry) => entry.isIntersecting).length);
			});
			for (const image of lazy) observer.observe(image);
		});
		return {
			busy:
				eager.length +
				shown +
				(window.__postkit?.snapshot().pendingRenders ?? 0),
			shape: `${content?.scrollHeight}:${scrollY}`,
		};
	}, LOAD_REACH);

export const settleLayout = async (page: Page) => {
	let previous = "";
	await expect
		.poll(
			async () => {
				await settleFrames(page);
				const { busy, shape } = await layoutState(page);
				const settled = busy === 0 && shape === previous;
				previous = shape;
				return settled;
			},
			{ timeout: 15_000, intervals: [100] },
		)
		.toBe(true);
};

const center = (target: Locator) =>
	target.evaluate((element) =>
		element.scrollIntoView({ block: "center", behavior: "instant" }),
	);

export const revealSettled = async (page: Page, target: Locator) => {
	await center(target);
	await settleLayout(page);
	await center(target);
	await settleLayout(page);
};

export const decodeImages = (page: Page) =>
	page.evaluate(async () => {
		await document.fonts.ready;
		await Promise.all(
			Array.from(document.images, (image) => {
				image.loading = "eager";
				return image.decode().catch(() => undefined);
			}),
		);
	});
