import { expect, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { press } from "../keys";
import { releaseEditor, waitForRenders } from "../../helpers/editor";
import { openSettings } from "../../helpers/inspector";
import { useFixture } from "../../helpers/fixture";
import { figures } from "../upload-progress/page";
import {
	ACCEPT_TOKENS,
	ANCHOR,
	NAME_ORDER,
	PICKED,
	anchor,
	answer,
	answerAll,
	batchLabel,
	card,
	carouselItems,
	diskBecomes,
	dropNamed,
	expectBatchLabel,
	expectPicker,
	expected,
	mediaOf,
	paletteRow,
	pasteNamed,
	pickerFrom,
	pngs,
} from "./page";

const carousel = (page: Page) =>
	page.locator('.postkit-content > [data-component="Carousel"]');

export const pickersTakeSeveral = async ({ page }: ContractContext) => {
	await mediaOf(page);
	await expectPicker(await paletteRow(page, "Image"), ACCEPT_TOKENS.image);
	await page.keyboard.press("Escape");
	await expectPicker(await paletteRow(page, "Carousel"), ACCEPT_TOKENS.media);
	await page.keyboard.press("Escape");
	await dropNamed(page, anchor(page), ["field.png"]);
	await answer(page);
	await expect(figures(page)).toHaveCount(1);
	const dialog = await openSettings(
		page,
		figures(page).first(),
		"Image settings",
	);
	const picker = await pickerFrom(page, () =>
		dialog.getByRole("button", { name: "Replace" }).click(),
	);
	await expectPicker(picker, ACCEPT_TOKENS.image);
};

export const dropThree = async ({ page, readDisk }: ContractContext) => {
	await mediaOf(page);
	await dropNamed(page, anchor(page), PICKED);
	for (const name of PICKED) await expect(card(page, name)).toBeVisible();
	await expectBatchLabel(page, "3 files · they'll form a carousel");
	await answerAll(page, PICKED.length);
	await expect(carousel(page)).toHaveCount(1);
	await expect(
		batchLabel(page),
		"the label goes when the batch settles",
	).toHaveCount(0);
	await diskBecomes(
		page,
		readDisk,
		await expected("uploads.carousel-3.mdx"),
		"three dropped files form one carousel in file-name order",
	);
};

export const pasteUploads = async ({
	page,
	readDisk,
	caretAt,
}: ContractContext) => {
	await mediaOf(page);
	await caretAt(ANCHOR);
	await pasteNamed(page, "image.png");
	await expect(card(page, "image.png")).toBeVisible();
	await answer(page);
	await expect(figures(page)).toHaveCount(1);
	await diskBecomes(
		page,
		readDisk,
		await expected("uploads.paste.mdx"),
		"a pasted image lands as an Image block",
	);
};

export const oneFails = async ({ page, readDisk }: ContractContext) => {
	await mediaOf(page);
	await dropNamed(page, anchor(page), PICKED);
	await answerAll(page, PICKED.length, ["IMG_2.png"]);
	await diskBecomes(
		page,
		readDisk,
		await expected("uploads.carousel-2.mdx"),
		"the two done files form the carousel",
	);
	const failed = card(page, "IMG_2.png");
	await expect(failed).toHaveAttribute("data-upload-phase", "failed");
	const placement = await failed.evaluate((element) => {
		const strip = document.querySelector(
			'.postkit-content > [data-component="Carousel"]',
		)!;
		return {
			inside: Boolean(element.closest(".carousel-items")),
			after: Boolean(
				strip.compareDocumentPosition(element) &
					Node.DOCUMENT_POSITION_FOLLOWING,
			),
		};
	});
	expect(placement, "the failed card sits after the strip").toEqual({
		inside: false,
		after: true,
	});
};

export const appendOneUndo = async (context: ContractContext) => {
	const { page, readDisk } = context;
	await dropThree(context);
	const added = ["b.png", "c.png", "d.png"];
	await dropNamed(page, carousel(page), added);
	await answerAll(page, added.length);
	await waitForRenders(page);
	await expect
		.poll(async () => carouselItems(await readDisk()), {
			message: "the appended files land at the end, in order",
			timeout: 15_000,
		})
		.toEqual([...NAME_ORDER, "b", "c", "d"]);
	await page.evaluate(() => window.__postkit!.view.focus());
	await press(page, "history.undo");
	await diskBecomes(
		page,
		readDisk,
		await expected("uploads.carousel-3.mdx"),
		"one ⌘Z removes every file of the append",
	);
};

const BLANK = '<Image alt="" />';

export const blankBecomesCarousel = async ({
	page,
	readDisk,
}: ContractContext) => {
	const fixture = useFixture("uploads");
	const source = await fixture.source();
	await releaseEditor(page);
	await page.unroute("**/_editor/save");
	await fixture.write(source.replace(`${ANCHOR}\n`, `${ANCHOR}\n\n${BLANK}\n`));
	await fixture.open(page);
	await waitForRenders(page);
	await mediaOf(page);
	const blank = page.locator('.postkit-content > [data-component="Image"]');
	const picker = await pickerFrom(page, () =>
		blank.getByRole("button", { name: "Choose images…" }).click(),
	);
	await expectPicker(picker, ACCEPT_TOKENS.image);
	await picker.setFiles(pngs(PICKED));
	await answerAll(page, PICKED.length);
	await diskBecomes(
		page,
		readDisk,
		await expected("uploads.carousel-3.mdx"),
		"three files on a blank Image turn it into one carousel",
	);
	await expect(figures(page)).toHaveCount(3);
};
