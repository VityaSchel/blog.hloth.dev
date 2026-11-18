import { expect } from "@playwright/test";
import { settleFrames, snapshot, waitForSaved } from "./editor";
import { expectInvariants } from "./invariants";
import {
	closeSurface,
	collectErrors,
	docHash,
	editorFocused,
	expectBytes,
	expectFixtureRestored,
	targetLocator,
} from "./contract-page";
import { expectMovement } from "./contract-movement";
import { expectChooser, expectDisabled, runAction } from "./contract-actions";
import { expectShortcut, expectShownDeclared } from "./contract-shortcuts";
import { press } from "../contracts/keys";
import type { ContractContext, PlannedTest } from "./contract-types";

type Body = (context: ContractContext, test: PlannedTest) => Promise<unknown>;

const opensByMouse: Body = async (context) => {
	if (context.spec.open.chooser) return expectChooser(context);
	await context.open("mouse");
};

const focusOnOpen: Body = async ({ page, spec, open }) => {
	await open(spec.open.keyboard ? "keyboard" : "mouse");
	await expect(targetLocator(page, spec.focusOnOpen!)).toBeFocused();
};

const escapeRestores: Body = async ({ page, spec, open, surface }) => {
	await open(spec.open.keyboard ? "keyboard" : "mouse");
	const { selection } = await snapshot(page);
	await page.keyboard.press("Escape");
	await expect(surface()).toBeHidden();
	await settleFrames(page);
	if (spec.escapeReturnsTo === "editor") {
		await expect.poll(() => editorFocused(page)).toBe(true);
		expect((await snapshot(page)).selection).toEqual(selection);
	} else await expect(targetLocator(page, spec.escapeReturnsTo!)).toBeFocused();
};

const outsideClick: Body = async ({ page, spec, open, surface }) => {
	await open();
	const hash = await docHash(page);
	const viewport = page.viewportSize()!;
	const point = spec.outside ?? {
		x: viewport.width - 4,
		y: Math.round(viewport.height / 2),
	};
	await page.mouse.click(point.x, point.y);
	await expect(surface()).toBeHidden();
	await settleFrames(page);
	expect(await docHash(page), "an outside click changes nothing").toBe(hash);
	expect(
		await page.evaluate(
			() => !document.activeElement || document.activeElement === document.body,
		),
		"focus is not left on body",
	).toBe(false);
};

const noErrors: Body = async (context) => {
	const errors = collectErrors(context.page);
	const { spec } = context;
	for (const route of ["mouse", "keyboard"] as const) {
		if (!spec.open[route] || (route === "mouse" && spec.open.chooser)) continue;
		await context.open(route);
		await context.close();
	}
	const first = spec.actions?.[0];
	if (first) await runAction(context, first);
	await waitForSaved(context.page);
	expect(errors, "console errors and page errors").toEqual([]);
};

const geometry: Body = async (context, test) => {
	if (test.kind !== "width") return;
	await context.page.setViewportSize({ width: test.width, height: 900 });
	await settleFrames(context.page);
	await context.open();
	await expectInvariants(
		context.page,
		[context.spec.surface],
		`${context.spec.component} at ${test.width}`,
		context.spec.waive,
	);
};

const reopen: Body = async ({ page, spec, open, close }) => {
	const { mouse, keyboard, target } = spec.reopen!;
	const order: ["mouse" | "keyboard", string][] = [
		["mouse", mouse[0]],
		["keyboard", keyboard],
		["mouse", mouse[1]],
	];
	for (const [route, anchor] of order) {
		await open(route, anchor);
		expect(await target(page), `${route} open targets "${anchor}"`).toContain(
			anchor,
		);
		await close();
	}
};

const bytes: Body = async (context, test) => {
	if (test.kind !== "action") return;
	await runAction(context, test.action);
	await expectBytes(context, test.action);
};

const undo: Body = async (context, test) => {
	if (test.kind !== "action") return;
	await runAction(context, test.action);
	await expectBytes(context, test.action);
	if (test.action.blur)
		await context.page.evaluate(() => window.__postkit!.view.focus());
	if (await context.surface().isVisible())
		await closeSurface(context.page, context.spec);
	await press(context.page, "history.undo");
	await expectFixtureRestored(context);
};

const persists: Body = async (context) => {
	const { page, spec } = context;
	const action = spec.actions?.find(
		(entry) => entry.name === spec.persist!.action,
	);
	if (!action)
		throw new Error(`persist names no action "${spec.persist!.action}"`);
	await runAction(context, action);
	const saved = action.bytes
		? await expectBytes(context, action)
		: await waitForSaved(page).then(context.readDisk);
	await page.reload();
	await page.waitForFunction(() => Boolean(window.__postkit));
	await expect.poll(context.readDisk).toBe(saved);
	if (spec.open.mouse || spec.open.keyboard) {
		await context.open();
		await spec.persist!.check?.(page, context.surface());
	}
};

const step: Body = async (context, test) => {
	await context.spec.steps![test.name](context);
};

export const BODIES: Record<PlannedTest["check"], Body> = {
	C1: opensByMouse,
	C2: (context) => context.open("keyboard"),
	C3: (context, test) =>
		test.kind === "action"
			? expectShortcut(context, test.action)
			: expectShownDeclared(context),
	C4: focusOnOpen,
	C5: (context) => expectMovement(context),
	C6: escapeRestores,
	C7: outsideClick,
	C8: async (context, test) => {
		if (test.kind === "disabled") await expectDisabled(context, test.item);
	},
	C9: bytes,
	C10: undo,
	C11: noErrors,
	C12: geometry,
	C13: reopen,
	C14: persists,
	step,
};
