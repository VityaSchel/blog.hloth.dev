import { expect, type Locator } from "@playwright/test";
import type { ContractContext } from "../run";
import { collectErrors } from "../../helpers/contract-page";
import { openImageSettings } from "../image-blur/page";
import { closePanel, openSideSettings } from "../image-side/page";
import {
	ADD,
	caretInCaption,
	caretInText,
	expectDisk,
	middle,
	menu,
	openBeside,
	panel,
	reveal,
	surfacesSeen,
	undoTo,
	watchSurfaces,
	type Side,
} from "./page";

const rowGeometry = (dialog: Locator) =>
	dialog.evaluate((root) =>
		Array.from(root.querySelectorAll('[data-field="switch"]')).map((row) => {
			const box = row.getBoundingClientRect();
			const note = row.querySelector('[id$="-note"]')!.getBoundingClientRect();
			const next = row.nextElementSibling?.getBoundingClientRect() ?? null;
			return {
				label: row.querySelector('[id$="-label"]')!.textContent,
				noteInside: note.bottom <= box.bottom + 0.5,
				clear: next === null || note.bottom <= next.top + 0.5,
				apart: next === null || box.bottom <= next.top + 0.5,
			};
		}),
	);

const SWITCHES = [
	"Padded background",
	"Show alt as caption",
	"Blur until clicked",
	"Open original on click",
];

const expectRowsFit = async (dialog: Locator, where: string) => {
	const rows = await rowGeometry(dialog);
	expect(
		rows.map((row) => row.label?.trim()),
		`${where}: every switch row`,
	).toEqual(SWITCHES);
	for (const row of rows)
		expect(row, `${where}: ${row.label}`).toMatchObject({
			noteInside: true,
			clear: true,
			apart: true,
		});
};

export const rowsFit = async (context: ContractContext) => {
	const { page } = context;
	for (const width of [720, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		await openImageSettings(page);
		await expectRowsFit(panel(page), `image in the text at ${width}`);
		await closePanel(page);
	}
	await openBeside(context, "left");
	for (const width of [720, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		await expectRowsFit(await openSideSettings(page), `side image at ${width}`);
		await closePanel(page);
	}
};

export const rightClickOpens =
	(side: Side) => async (context: ContractContext) => {
		const { page, readDisk } = context;
		const errors = collectErrors(page);
		const source = await openBeside(context, side);
		await caretInText(page);
		const figure = await reveal(page);
		await watchSurfaces(page);
		const point = await middle(figure.locator("img").first());
		await page.mouse.click(point.x, point.y, { button: "right" });
		await expect(
			menu(page),
			"Block actions opens at the pointer",
		).toBeVisible();
		const add = menu(page).getByRole("menuitem", { name: ADD, exact: true });
		await expect(add, "with Add caption").toBeVisible();
		await expect
			.poll(() => surfacesSeen(page), {
				message: "the native menu is refused and no settings ever show",
			})
			.toEqual({ prevented: [true], settings: false });
		await add.click();
		await caretInCaption(page);
		await page.keyboard.type("Beside the text");
		await expectDisk(page, readDisk, `${side}-caption`);
		await undoTo(context, source);
		expect(errors, "console errors and page errors").toEqual([]);
	};

export const settingsAddCaption = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openBeside(context, "left");
	const dialog = await openSideSettings(page);
	await dialog.getByRole("button", { name: ADD, exact: true }).click();
	await expect(panel(page), "the settings close").toHaveCount(0);
	await caretInCaption(page);
	await page.keyboard.type("Beside the text");
	await expectDisk(page, readDisk, "left-caption");
	const again = await openSideSettings(page);
	await expect(
		again.getByRole("button", { name: ADD, exact: true }),
		"a captioned image offers no Add caption",
	).toHaveCount(0);
	await closePanel(page);
	await undoTo(context, source);
};

export const textAddCaption = async (context: ContractContext) => {
	const { page, readDisk, before } = context;
	await openImageSettings(page);
	await panel(page).getByRole("button", { name: ADD, exact: true }).click();
	await expect(panel(page), "the settings close").toHaveCount(0);
	await caretInCaption(page);
	await page.keyboard.type("Under the picture");
	await expectDisk(page, readDisk, "text-caption");
	await undoTo(context, before);
};

export const hotkeyOnSide = async (context: ContractContext) => {
	const { page } = context;
	await openBeside(context, "right");
	for (const width of [720, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		const figure = await reveal(page);
		await figure.locator("img").first().click();
		await expect(figure).toHaveClass(/is-selected/);
		await page.keyboard.press("ControlOrMeta+/");
		await expect(menu(page), `Block actions at ${width}`).toBeVisible();
		await expect(
			menu(page).getByRole("menuitem", { name: ADD, exact: true }),
		).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(menu(page)).toBeHidden();
	}
};
