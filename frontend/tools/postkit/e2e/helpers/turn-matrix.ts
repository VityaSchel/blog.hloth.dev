import { expect, type Locator, type Page } from "@playwright/test";
import { waitForSaved } from "./editor";
import { readRealPost, realSource } from "./real-post";
import { ANCHOR } from "./real-openers";
import {
	checkedStyle,
	quotedCode,
	sameOnPage,
	toolbarAbsent,
	toolbarStyle,
} from "./turn-into";

export const TURN_TEXT =
	"Itatur? Quiatae cullecum rem ent aut odis in re eossequodi nonsequ idebis ne sapicia is sinveli squiatum, core et que aut hariosam ex eat.";

export type TurnStep = { pick: string; css: string; line: string };

export const turnBlock = (
	page: Page,
	css: string,
	text: string | RegExp = ANCHOR,
) => page.locator(`.postkit-content ${css}`, { hasText: text }).last();

export const walkTurnMatrix = async (
	page: Page,
	steps: TurnStep[],
	convert: (page: Page, block: Locator, pick: string) => Promise<unknown>,
) => {
	const original = await realSource();
	const quoted = await quotedCode(page);
	let css = "p";
	for (const step of steps) {
		await convert(page, turnBlock(page, css), step.pick);
		css = step.css;
		const target = turnBlock(page, css);
		await expect(target).toHaveCount(1);
		expect({
			step: step.pick,
			handle: await checkedStyle(page, target),
			toolbar:
				step.pick === "Code block"
					? await toolbarAbsent(page, target)
					: await toolbarStyle(page, target),
		}).toEqual({
			step: step.pick,
			handle: step.pick,
			toolbar: step.pick === "Code block" ? "none" : step.pick,
		});
		await waitForSaved(page);
		await expect
			.poll(readRealPost)
			.toBe(original.replace(TURN_TEXT, step.line));
		expect(await quotedCode(page)).toBe(quoted);
		await sameOnPage(page, target, css, ANCHOR);
	}
};
