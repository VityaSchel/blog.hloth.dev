import { expect } from "@playwright/test";
import { closeSurface, expectBytes } from "./contract-page";
import { runAction } from "./contract-actions";
import { commandKeys, registryEntry, shownChord } from "../contracts/keys";
import type { ContractAction, ContractContext } from "./contract-types";

const chordsOf = (action: ContractAction) => {
	if (action.chord) return [action.chord];
	if (!action.shortcut) return [];
	const entry = registryEntry(action.shortcut);
	return process.platform === "darwin"
		? entry.keys
		: [...entry.keys, ...entry.nonMacKeys];
};

const shownChords = async ({ surface }: ContractContext) =>
	surface()
		.locator("[data-slot='kbd']")
		.evaluateAll((elements) =>
			elements
				.filter((element) => (element as HTMLElement).offsetParent !== null)
				.map((element) => element.textContent?.trim() ?? "")
				.filter(Boolean),
		);

export const expectShownDeclared = async (context: ContractContext) => {
	await context.open();
	const declared = new Set(
		(context.spec.actions ?? []).flatMap(chordsOf).map(shownChord),
	);
	const shown = await shownChords(context);
	expect(
		shown.filter((chord) => !declared.has(chord)),
		"chords shown in the surface that no action presses",
	).toEqual([]);
};

const expectShownOnItem = async (
	context: ContractContext,
	action: ContractAction,
) => {
	await context.open(undefined, action.at ?? action.caret);
	const row = context
		.surface()
		.getByRole(action.role ?? "menuitem", { name: action.item, exact: true })
		.first();
	const keys = action.shortcut
		? commandKeys(action.shortcut)
		: (action.chord ?? "");
	await expect(row.locator("[data-slot='kbd']").first()).toHaveText(
		shownChord(keys),
	);
	await closeSurface(context.page, context.spec);
};

export const expectShortcut = async (
	context: ContractContext,
	action: ContractAction,
) => {
	if (action.item) await expectShownOnItem(context, action);
	await runAction(context, { ...action, item: undefined, run: undefined });
	if (action.bytes) await expectBytes(context, action);
	if (action.effect) await action.effect(context.page);
	if (!action.bytes && !action.effect)
		throw new Error(
			`${context.spec.component} · ${action.name}: a shortcut needs bytes or an effect to observe`,
		);
};
