import { expect } from "@playwright/test";
import type { ContractContext } from "../run";
import { collectErrors } from "../../helpers/contract-page";
import { blockHandle, settleFrames } from "../../helpers/editor";
import { dragBlock } from "../../helpers/drag";
import { hoverBlockStart } from "../../helpers/real-post";
import { openImageSettings, standalone } from "../image-blur/page";
import {
	choice,
	closePanel,
	expectDisk,
	expectedFile,
	expectSource,
	openSideSettings,
	openVariant,
	position,
	revealSide,
	rotation,
	sideFacts,
	undoTo,
} from "./page";

export const RIGHT = '<Image src={imga47d9fb73} alt="" side="right" />';
const MULTI_ALT =
	'<Image src={imga47d9fb73} alt={"First line\\nSecond line"} side="left" />';

export const positionRoundTrip = async (context: ContractContext) => {
	const { page, readDisk, before } = context;
	const errors = collectErrors(page);
	await openImageSettings(page);
	await expect(position(page)).toBeVisible();
	await expect(choice(page, "In the text")).toHaveAttribute(
		"aria-checked",
		"true",
	);
	await expect(rotation(page), "no Rotation in the text").toHaveCount(0);
	await choice(page, "Right side").click();
	await expectDisk(page, readDisk, "right");
	const image = await standalone(page);
	await expect
		.poll(() => sideFacts(image))
		.toMatchObject({ side: "right", float: "right", rotate: "4deg" });
	await expect(rotation(page)).toHaveAttribute("placeholder", "4");
	await choice(page, "Left side").click();
	await expectDisk(page, readDisk, "left");
	await expect
		.poll(() => sideFacts(image))
		.toMatchObject({ side: "left", float: "left", rotate: "-4deg" });
	await expect(rotation(page)).toHaveAttribute("placeholder", "-4");
	await choice(page, "In the text").click();
	await expectSource(page, readDisk, before, "In the text writes no side");
	await expect(rotation(page)).toHaveCount(0);
	await closePanel(page);
	await undoTo(context, await expectedFile("left"), "⌘Z puts it left");
	await undoTo(context, await expectedFile("right"), "⌘Z puts it right");
	await undoTo(context, before, "⌘Z gives the fixture bytes back");
	expect(errors, "console errors and page errors").toEqual([]);
};

const setRotation = async (context: ContractContext, value: string) => {
	const field = rotation(context.page);
	await field.fill(value);
	await field.press("Tab");
	await settleFrames(context.page);
};

export const rotationWrites = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context, RIGHT);
	const dialog = await openSideSettings(page);
	await expect(
		dialog.getByRole("spinbutton", { name: "Rotation" }),
	).toHaveValue("");
	await setRotation(context, "0");
	await expectDisk(page, readDisk, "straight");
	const image = page.locator('.postkit-content > [data-side="right"]');
	await expect.poll(() => sideFacts(image)).toMatchObject({ rotate: "0deg" });
	await setRotation(context, "4");
	await expectSource(page, readDisk, source, "the default tilt is not written");
	await setRotation(context, "-6");
	await expectDisk(page, readDisk, "tilted");
	await expect.poll(() => sideFacts(image)).toMatchObject({ rotate: "-6deg" });
	await closePanel(page);
	await undoTo(context, source, "⌘Z removes the tilt");
	await undoTo(context, await expectedFile("straight"), "⌘Z goes back to 0");
};

const gripOn = async (context: ContractContext) => {
	const { page } = context;
	const image = await revealSide(page);
	await hoverBlockStart(page, image);
	const grip = (await blockHandle(page).boundingBox())!;
	const box = (await image.boundingBox())!;
	expect(
		grip.x >= box.x &&
			grip.y >= box.y &&
			grip.x + grip.width <= box.x + box.width,
		"the grip sits on the image's corner, off the text",
	).toBe(true);
	return image;
};

export const captionBeside = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context, RIGHT);
	const image = await gripOn(context);
	await page.getByRole("button", { name: "Block actions" }).click();
	await page.getByRole("menuitem", { name: "Add caption" }).click();
	await settleFrames(page);
	await page.keyboard.type("Beside the text");
	await expectDisk(page, readDisk, "caption");
	const facts = await sideFacts(image);
	expect(facts.float, "the captioned image still floats").toBe("right");
	expect(facts.caption, "the caption is as wide as the image").toBe(
		facts.width,
	);
	await undoTo(context, source, "⌘Z removes the caption");
};

export const gripMoves = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context, RIGHT);
	const image = await gripOn(context);
	const below = page.locator(".postkit-content > p", {
		hasText: "The blockquote element represents",
	});
	await dragBlock(page, image, async () => {
		const box = (await below.boundingBox())!;
		return { x: box.x + 40, y: box.y + box.height + 6 };
	});
	await expectDisk(page, readDisk, "moved");
	await expect(
		page.locator('.postkit-content > [data-side="right"]'),
		"the moved image still floats beside the text",
	).toHaveCSS("float", "right");
	await undoTo(context, source, "⌘Z moves it back");
};

export const forceAltStacks = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context, MULTI_ALT);
	const dialog = await openSideSettings(page);
	await dialog.getByRole("switch", { name: "Show alt as caption" }).click();
	await expectDisk(page, readDisk, "forcealt");
	const image = page.locator('.postkit-content > [data-side="left"]');
	await expect(image.locator(".img-with-background > p")).toHaveText(
		"First line\nSecond line",
	);
	const box = await image.evaluate((root) => {
		const backdrop = root.querySelector(".img-with-background")!;
		const alt = backdrop.querySelector(":scope > p")!;
		const picture = backdrop.querySelector("picture")!.getBoundingClientRect();
		return {
			direction: getComputedStyle(backdrop).flexDirection,
			breaks: getComputedStyle(alt).whiteSpace,
			below: alt.getBoundingClientRect().top >= picture.bottom - 1,
			fits:
				(backdrop as HTMLElement).offsetWidth <=
				(root as HTMLElement).offsetWidth,
		};
	});
	expect(box).toEqual({
		direction: "column",
		breaks: "pre-wrap",
		below: true,
		fits: true,
	});
	await closePanel(page);
	await undoTo(context, source, "⌘Z turns the alt caption off");
};

export const albumDrops = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(
		context,
		'<Image src={imga47d9fb73} alt="" side="left" rotate={-6} />',
	);
	const dialog = await openSideSettings(page);
	await dialog
		.getByRole("radiogroup", { name: "Display as" })
		.getByRole("radio", { name: "Carousel" })
		.click();
	await expectDisk(page, readDisk, "carousel");
	await undoTo(context, source, "⌘Z puts the side image back");
};
