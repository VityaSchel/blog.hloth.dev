import { expect } from "@playwright/test";
import type { ContractContext } from "../run";
import { grid } from "../gallery/page";
import { blockMenu, formRow, turnInto } from "../video-forms/page";
import {
	expectDisk,
	note,
	OPENING,
	openLayout,
	openVariant,
	segment,
	THIRD,
	undoTo,
} from "./page";

const SECOND = '\t<Image alt="Second picture" src={galleryTwo} />\n';

export const onePicture = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context, (text) =>
		text
			.replace(SECOND, "")
			.replace(THIRD, "")
			.replace(OPENING, '<Gallery caption="Three pictures" layout="featured">'),
	);
	await openLayout(page, 1);
	await expect(segment(page, "Featured")).toHaveAttribute(
		"aria-checked",
		"true",
	);
	await expect(segment(page, "Featured")).toHaveAttribute(
		"aria-disabled",
		"true",
	);
	await expect(segment(page, "Rows")).not.toHaveAttribute("aria-disabled");
	await expect(note(page)).toHaveText(
		"Featured needs 2 or more pictures, so it shows as rows. Columns needs 3 or more pictures.",
	);
	await page.keyboard.press("Escape");
	await page.keyboard.press("Escape");
	const menu = await blockMenu(page, grid(page));
	const submenu = await turnInto(page, menu);
	await formRow(submenu, "Regular image").click();
	await expectDisk(page, readDisk, "one-image");
	await undoTo(context, source, "one ⌘Z puts the Featured gallery back");
};
