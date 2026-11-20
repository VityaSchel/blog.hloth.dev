import { expect, type Page } from "@playwright/test";
import { settleFrames } from "./editor";
import { descriptionOf, docHash, isDisabled } from "./contract-page";
import { press, pressKeys } from "../contracts/keys";
import type {
	ContractAction,
	ContractContext,
	DisabledItem,
} from "./contract-types";
import { armChooser } from "./file-chooser";

const tokens = (accept: string) =>
	accept
		.split(",")
		.map((token) => token.trim())
		.filter(Boolean)
		.sort();

export const expectChooser = async ({ page, spec }: ContractContext) => {
	const chooser = spec.open.chooser!;
	const { picked: opened } = await armChooser(page);
	await spec.open.mouse!(page);
	const picker = await opened;
	expect(picker.isMultiple(), "the file picker takes several files").toBe(
		chooser.multiple,
	);
	if (chooser.accept)
		expect(
			tokens((await picker.element().getAttribute("accept")) ?? ""),
			"accept tokens, compared as a set",
		).toEqual(tokens(chooser.accept.join(",")));
};

const pressChord = (page: Page, action: ContractAction) =>
	action.shortcut
		? press(page, action.shortcut)
		: pressKeys(page, action.chord!);

export const runAction = async (
	context: ContractContext,
	action: ContractAction,
) => {
	const { page, spec } = context;
	if (!action.item && !action.run && !action.prepare) {
		const caret = action.caret ?? action.at ?? spec.open.keyboard?.caret;
		if (caret) await context.caretAt(caret);
		await pressChord(page, action);
	} else {
		await context.open(undefined, action.at ?? action.caret);
		const surface = context.surface();
		await action.prepare?.(page, surface);
		if (action.run) await action.run(page, surface);
		else if (action.item)
			await surface
				.getByRole(action.role ?? "menuitem", {
					name: action.item,
					exact: true,
				})
				.click();
		else await pressChord(page, action);
	}
	await settleFrames(page);
};

export const expectDisabled = async (
	context: ContractContext,
	disabled: DisabledItem,
) => {
	const { page, spec } = context;
	const route = spec.open.keyboard ? "keyboard" : "mouse";
	await context.open(
		route,
		route === "keyboard" ? disabled.caret : disabled.at,
	);
	const surface = context.surface();
	const item = surface
		.getByRole(disabled.role ?? "menuitem", {
			name: disabled.item,
			exact: true,
		})
		.first();
	expect(await isDisabled(item), `${disabled.item} is disabled`).toBe(true);
	const hash = await docHash(page);
	await item.click({ force: true });
	await settleFrames(page);
	await expect(
		surface,
		"a click on a disabled item keeps it open",
	).toBeVisible();
	await item.press("Enter").catch(() => undefined);
	await settleFrames(page);
	expect(await docHash(page), "click and Enter change nothing").toBe(hash);
	if (await descriptionOf(item)) return;
	await item.hover({ force: true });
	await expect(
		page.getByRole("tooltip"),
		`${disabled.item} explains why it is disabled`,
	).toBeVisible();
};
