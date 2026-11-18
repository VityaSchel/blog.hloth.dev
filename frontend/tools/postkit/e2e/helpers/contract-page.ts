import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import { settleFrames, snapshot, syncSelection, waitForSaved } from "./editor";
import { selectTextIn } from "./text-select";
import { pressStep } from "../contracts/keys";
import { anchorsRange, expectSplice } from "../contracts/expect-splice";
import { CONTRACTS_EXPECTED, unapprovedExpected } from "./contract-approval";
import type {
	Contract,
	ContractAction,
	ContractContext,
	Target,
} from "./contract-types";

export const caretAt = async (page: Page, text: string) => {
	await selectTextIn(page, { in: ".postkit-content", text, collapse: "end" });
	await syncSelection(page);
};

export const surfaceOf = (page: Page, spec: Contract) =>
	page.locator(spec.surface).first();

export const primaryRoute = (spec: Contract) =>
	spec.open.mouse ? "mouse" : "keyboard";

export const openSurface = async (
	page: Page,
	spec: Contract,
	route: "mouse" | "keyboard" = primaryRoute(spec),
	at?: string,
) => {
	if (route === "mouse") {
		if (!spec.open.mouse) throw new Error(`${spec.component}: no mouse route`);
		await spec.open.mouse(page, at);
	} else {
		const keyboard = spec.open.keyboard;
		if (!keyboard) throw new Error(`${spec.component}: no keyboard route`);
		await caretAt(page, at ?? keyboard.caret);
		for (const step of keyboard.keys) await pressStep(page, step);
	}
	await expect(surfaceOf(page, spec)).toBeVisible();
	await settleFrames(page);
};

export const closeSurface = async (page: Page, spec: Contract) => {
	await page.keyboard.press("Escape");
	await expect(surfaceOf(page, spec)).toBeHidden();
	await settleFrames(page);
};

export const targetLocator = (page: Page, target: Target) =>
	"selector" in target
		? page.locator(target.selector).first()
		: page.getByRole(target.role, { name: target.name }).first();

export const editorFocused = (page: Page) =>
	page.evaluate(() => window.__postkit!.view.hasFocus());

export const docHash = async (page: Page) => (await snapshot(page)).hash;

export const collectErrors = (page: Page) => {
	const errors: string[] = [];
	page.on("console", (message) => {
		if (message.type() === "error") errors.push(message.text());
	});
	page.on("pageerror", (error) => errors.push(error.message));
	return errors;
};

const REFERENCE = /(?<![\w.])\.\/([\w.-]+\.[A-Za-z0-9]+)/g;

export const referencedFiles = (source: string) => [
	...new Set([...source.matchAll(REFERENCE)].map((match) => match[1])),
];

export const missingFiles = (source: string, directory: string) =>
	referencedFiles(source).filter(
		(name) => !existsSync(path.join(directory, name)),
	);

export const expectFixtureRestored = async (context: ContractContext) => {
	await waitForSaved(context.page);
	await expect
		.poll(context.readDisk, { message: "one undo restores the fixture bytes" })
		.toBe(context.before);
	expect(
		missingFiles(context.before, context.directory),
		"every ./file the fixture references is back on disk",
	).toEqual([]);
};

const anchorsOf = (spec: Contract, action: ContractAction) => {
	const anchors =
		action.range ??
		[action.caret ?? action.at ?? spec.open.keyboard?.caret].filter(
			(anchor): anchor is string => Boolean(anchor),
		);
	if (!anchors.length)
		throw new Error(
			`${spec.component} · ${action.name}: declare range (the blocks the change is confined to)`,
		);
	return anchors;
};

export const expectBytes = async (
	context: ContractContext,
	action: ContractAction,
) => {
	const name = action.bytes!;
	const file = path.join(CONTRACTS_EXPECTED, name);
	const expected = await readFile(file, "utf8");
	const range = anchorsRange(context.before, anchorsOf(context.spec, action));
	expectSplice(context.before, expected, range, `expected/${name}`);
	if (process.env.E2E_GATE === "1")
		expect(
			unapprovedExpected([name]),
			`expected/${name} changed since it was approved; a verifier runs goldens:approve`,
		).toEqual([]);
	await waitForSaved(context.page);
	await expect
		.poll(context.readDisk, { message: `disk equals expected/${name}` })
		.toBe(expected);
	expectSplice(context.before, await context.readDisk(), range, "disk");
	return expected;
};

export const currentItem = (surface: Locator) =>
	surface.evaluate((root) => {
		const active = document.activeElement;
		const label = (element: Element | null | undefined) =>
			element
				? `${element.getAttribute("role") ?? element.tagName}:${(element.getAttribute("aria-label") ?? element.textContent ?? "").trim()}`
				: null;
		if (active && active !== root && root.contains(active)) {
			const pointed = active.getAttribute("aria-activedescendant");
			return label(pointed ? document.getElementById(pointed) : active);
		}
		const descendant = root
			.querySelector("[aria-activedescendant]")
			?.getAttribute("aria-activedescendant");
		if (descendant) return label(document.getElementById(descendant));
		return label(
			root.querySelector("[data-highlighted], [aria-selected='true']"),
		);
	});

export const focusInside = (surface: Locator) =>
	surface.evaluate((root) => root.contains(document.activeElement));

export const isDisabled = (item: Locator) =>
	item.evaluate(
		(element) =>
			element.getAttribute("aria-disabled") === "true" ||
			element.hasAttribute("disabled") ||
			element.hasAttribute("data-disabled"),
	);

export const descriptionOf = (item: Locator) =>
	item.evaluate((element) => {
		const ids = element.getAttribute("aria-describedby")?.split(/\s+/) ?? [];
		const described = ids
			.map((id) => document.getElementById(id)?.textContent ?? "")
			.join(" ");
		return `${described} ${element.getAttribute("title") ?? ""}`.trim();
	});
