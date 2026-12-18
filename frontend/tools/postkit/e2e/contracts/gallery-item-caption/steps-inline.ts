import { expect, type Locator, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { collectErrors } from "../../helpers/contract-page";
import { settleFrames } from "../../helpers/editor";
import { useFixture } from "../../helpers/fixture";
import { grid } from "../gallery/page";
import { field, openPicture, openVariant, overlay, SECOND } from "./page";

const PICTURED = [
	'\t<Image alt="Second picture" src={galleryTwo}>',
	'\t\tSeen ![](./gallery-three.avif) with <Emoji icon="bonk" /> here',
	"\t</Image>",
].join("\n");

const loaded = (caption: Locator) =>
	expect
		.poll(() =>
			caption.evaluate((node) =>
				Array.from(node.querySelectorAll("img")).map(
					(img) => img.complete && img.naturalWidth > 0,
				),
			),
		)
		.toEqual([true, true]);

const atoms = async (caption: Locator) => {
	await loaded(caption);
	return caption.evaluate((node) => {
		const frame = node.getBoundingClientRect();
		return Array.from(node.querySelectorAll("img")).map((img) => {
			const target = img.closest("span.inline-block") ?? img;
			const box = target.getBoundingClientRect();
			return {
				kind: target === img ? "picture" : "emoji",
				left: Math.round(box.left - frame.left),
				top: Math.round(box.top - frame.top),
				width: Math.round(box.width),
				height: Math.round(box.height),
				display: getComputedStyle(target).display,
			};
		});
	});
};

const onThePage = async (page: Page) => {
	const context = await page
		.context()
		.browser()!
		.newContext({ serviceWorkers: "block", viewport: page.viewportSize() });
	const reader = await context.newPage();
	const { origin } = new URL(page.url());
	await reader.goto(`${origin}/${useFixture("gallery").slug}`);
	const caption = reader
		.locator("figure.gallery .gallery-cell")
		.nth(1)
		.locator("figcaption");
	await caption.scrollIntoViewIfNeeded();
	const found = await atoms(caption);
	await context.close();
	return found;
};

export const picturesDrawnLikeThePage = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const errors = collectErrors(page);
	const source = await openVariant(context, (before) =>
		before.replace(`\t${SECOND}`, PICTURED),
	);
	await grid(page).scrollIntoViewIfNeeded();
	await expect(grid(page)).not.toHaveClass(/is-pending/);
	await settleFrames(page);
	const own = await atoms(overlay(page, 1));
	expect(
		own.map(({ kind, height, display }) => [kind, height, display]),
	).toEqual([
		["picture", 24, "inline-block"],
		["emoji", 24, "inline-block"],
	]);
	expect(own, "the same boxes as the page").toEqual(await onThePage(page));
	await openPicture(page);
	await expect(
		field(page),
		"the caption stays code in the field",
	).toBeDisabled();
	expect(await readDisk(), "nothing written").toBe(source);
	expect(errors, "console errors and page errors").toEqual([]);
};
