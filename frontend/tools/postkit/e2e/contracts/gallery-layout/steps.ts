import { expect } from "@playwright/test";
import type { ContractContext } from "../run";
import { collectErrors } from "../../helpers/contract-page";
import { settleFrames } from "../../helpers/editor";
import { selectionType } from "../gallery/page";
import {
	editorShape,
	expectDisk,
	expectedFile,
	expectSource,
	note,
	OPENING,
	openLayout,
	openVariant,
	pageShape,
	segment,
	THIRD,
	undoTo,
} from "./page";

const REASON = "Columns needs 3 or more pictures";
const MULTI = '<Gallery\n\tcaption="Three pictures"\n\tlayout="featured"\n>';

const pressedIs = (context: ContractContext, label: string) =>
	expect(segment(context.page, label)).toHaveAttribute("aria-checked", "true");

const drawnLikeThePage = async ({ page }: ContractContext, message: string) => {
	await settleFrames(page);
	await expect
		.poll(async () => (await editorShape(page)) === (await pageShape(page)), {
			message,
		})
		.toBe(true);
	return editorShape(page);
};

export const setEachLayout = async (context: ContractContext) => {
	const { page, readDisk, before } = context;
	const errors = collectErrors(page);
	await openLayout(page);
	await pressedIs(context, "Rows");
	await expect(note(page)).toHaveText("Pictures in rows that fill the column.");
	const rows = await editorShape(page);
	await segment(page, "Featured").click();
	await expectDisk(page, readDisk, "featured");
	await pressedIs(context, "Featured");
	const featured = await drawnLikeThePage(context, "Featured is the site's");
	await segment(page, "Columns").click();
	await expectDisk(page, readDisk, "columns");
	const columns = await drawnLikeThePage(context, "Columns is the site's");
	expect(new Set([rows, featured, columns]).size, "three drawings").toBe(3);
	await segment(page, "Rows").click();
	await expectSource(page, readDisk, before, "Rows writes no layout");
	await expect
		.poll(() => editorShape(page), { message: "Rows again" })
		.toBe(rows);
	await undoTo(context, await expectedFile("columns"), "⌘Z gives Columns");
	await undoTo(context, await expectedFile("featured"), "⌘Z gives Featured");
	await undoTo(context, before, "⌘Z gives the fixture bytes back");
	await expect.poll(() => editorShape(page)).toBe(rows);
	expect(errors, "console errors and page errors").toEqual([]);
};

export const byKeyboard = async (context: ContractContext) => {
	const { page, readDisk } = context;
	await openLayout(page);
	await segment(page, "Rows").focus();
	await page.keyboard.press("ArrowRight");
	await expect(segment(page, "Featured")).toBeFocused();
	await page.keyboard.press("Enter");
	await expectDisk(page, readDisk, "featured");
	await expect(
		segment(page, "Featured"),
		"focus stays on the segment",
	).toBeFocused();
	await page.keyboard.press("ArrowRight");
	await page.keyboard.press("Space");
	await expectDisk(page, readDisk, "columns");
};

export const twoPictures = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context, (text) => text.replace(THIRD, ""));
	await openLayout(page, 2);
	const columns = segment(page, "Columns");
	await expect(columns).toHaveAttribute("aria-disabled", "true");
	await expect(segment(page, "Featured")).not.toHaveAttribute("aria-disabled");
	await expect(note(page)).toHaveText(
		`Pictures in rows that fill the column. ${REASON}.`,
	);
	await expect(columns).toHaveAccessibleDescription(REASON);
	await columns.hover({ force: true });
	await expect(
		page.locator("[data-hint-tooltip]").filter({ hasText: REASON }),
		"the reason shows on hover",
	).toBeVisible();
	await columns.click({ force: true });
	await columns.press("Enter");
	await settleFrames(page);
	await pressedIs(context, "Rows");
	expect(await readDisk(), "a disabled segment writes nothing").toBe(source);
	await segment(page, "Featured").click();
	await expectDisk(page, readDisk, "two-featured");
	await undoTo(context, source, "⌘Z gives the two-picture bytes back");
};

export const displayAsDrops = async (context: ContractContext) => {
	const { page, readDisk, before } = context;
	const source = await openVariant(context, (text) =>
		text.replace(
			OPENING,
			'<Gallery caption="Three pictures" layout="featured">',
		),
	);
	await openLayout(page);
	await pressedIs(context, "Featured");
	const display = page.locator("#postkit-field-display-as-note");
	await expect(display).toHaveText(
		"Every item at once, in a grid. A carousel drops the Featured layout.",
	);
	await page.locator("#postkit-field-display-as-carousel").click();
	await expectDisk(page, readDisk, "carousel");
	expect(await selectionType(page)).toBe("node:carousel");
	await expect(page.locator("#postkit-field-layout")).toHaveCount(0);
	await page.locator("#postkit-field-display-as-gallery").click();
	await expectSource(page, readDisk, before, "back to Gallery has no layout");
	await pressedIs(context, "Rows");
	await undoTo(
		context,
		await expectedFile("carousel"),
		"⌘Z gives the carousel",
	);
	await undoTo(context, source, "⌘Z brings Featured back");
	await openLayout(page);
	await pressedIs(context, "Featured");
};

export const multiLine = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context, (text) =>
		text.replace(OPENING, MULTI),
	);
	await openLayout(page);
	await pressedIs(context, "Featured");
	await segment(page, "Columns").click();
	await expectDisk(page, readDisk, "multi-columns");
	await segment(page, "Rows").click();
	await expectDisk(page, readDisk, "multi-rows");
	await segment(page, "Featured").click();
	await expectSource(
		page,
		readDisk,
		source,
		"Featured gives the author's line back",
	);
	await undoTo(context, await expectedFile("multi-rows"), "⌘Z gives Rows");
	await undoTo(
		context,
		await expectedFile("multi-columns"),
		"⌘Z gives Columns",
	);
	await undoTo(context, source, "⌘Z gives the author's bytes back");
};
