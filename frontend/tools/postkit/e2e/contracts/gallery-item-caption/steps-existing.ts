import { expect } from "@playwright/test";
import type { ContractContext } from "../run";
import { title } from "../gallery/page";
import {
	commitCaption,
	expectDisk,
	expectSource,
	field,
	ITEM_VIEW,
	openPicture,
	openVariant,
	overlay,
	SECOND,
} from "./page";

export const WRAPPED = [
	"\t<Image",
	'\t\talt="Second picture"',
	"\t\tsrc={galleryTwo}",
	"\t>",
	"\t\t[“Restart Coffee”](https://example.org/coffee), Vilanova i la",
	"\t\tGeltrú",
	"\t</Image>",
].join("\n");

const SHOWN =
	"[“Restart Coffee”](https://example.org/coffee), Vilanova i la Geltrú";

export const existingLoads = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context, (before) =>
		before.replace(`\t${SECOND}`, WRAPPED),
	);
	await expect(overlay(page, 1)).toHaveText(
		"“Restart Coffee”, Vilanova i la Geltrú",
	);
	await openPicture(page);
	await expect(field(page), "the file's Markdown, wrap as a space").toHaveValue(
		SHOWN,
	);
	await field(page).click();
	await page.keyboard.press("Escape");
	await expect(page.locator(ITEM_VIEW), "Esc leaves the picture").toBeHidden();
	await expect(title(page), "back in the gallery's settings").toHaveText(
		/^Gallery\b/,
	);
	await expectSource(
		page,
		readDisk,
		source,
		"an unchanged field writes nothing",
	);
	await openPicture(page);
	await field(page).click();
	await field(page).evaluate((control: HTMLTextAreaElement) =>
		control.setSelectionRange(control.value.length, control.value.length),
	);
	await page.keyboard.type(", Spain");
	await commitCaption(page);
	await expectDisk(page, readDisk, "existing");
	await expect(overlay(page, 1)).toHaveText(
		"“Restart Coffee”, Vilanova i la Geltrú, Spain",
	);
};
