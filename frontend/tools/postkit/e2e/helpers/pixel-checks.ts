import { expect, type Locator, type Page } from "@playwright/test";
import { paintedArc, paintedBox } from "./pixel-boxes";
import { slowStatus } from "./real-openers";
import { MENU_ITEM } from "./surfaces";
import {
	geometry,
	MENU_TIER,
	PANEL_TIER,
	type Corner,
	type Tier,
} from "./styles";

const SHELL = '[data-slot="input-group"]';
const CELL = '[data-slot="command-item"], [data-slot="palette-row"]';
const ALL: Corner[] = ["top-left", "top-right", "bottom-left", "bottom-right"];
const TOP: Corner[] = ["top-left", "top-right"];

type Check = { name: string; tier: Tier; controls: [Corner[], string][] };

export const PIXEL_CHECKS: Check[] = [
	{ name: "block-menu", tier: MENU_TIER, controls: [[ALL, MENU_ITEM]] },
	{ name: "submenu", tier: MENU_TIER, controls: [[ALL, MENU_ITEM]] },
	{ name: "toolbar", tier: MENU_TIER, controls: [[ALL, "button"]] },
	{ name: "text-style", tier: MENU_TIER, controls: [[ALL, MENU_ITEM]] },
	{ name: "inline-style", tier: MENU_TIER, controls: [[ALL, MENU_ITEM]] },
	{ name: "link", tier: PANEL_TIER, controls: [[TOP, "input, button"]] },
	{
		name: "palette",
		tier: MENU_TIER,
		controls: [[TOP, SHELL]],
	},
	{
		name: "palette-emoji",
		tier: MENU_TIER,
		controls: [
			[TOP, SHELL],
			[["bottom-left"], CELL],
		],
	},
	{
		name: "inspector-emoji",
		tier: PANEL_TIER,
		controls: [
			[TOP, SHELL],
			[["bottom-left"], CELL],
		],
	},
	{
		name: "image-inspector",
		tier: PANEL_TIER,
		controls: [[["top-right"], "button, input"]],
	},
];

export const nearest = async (surface: Locator, css: string, corner: Corner) =>
	surface.locator(css).nth((await geometry(surface, css, corner)).index);

export const expectStatusPill = async (page: Page) => {
	const status = await slowStatus(page);
	const pill = await paintedBox(page, status, 4, undefined, 11);
	expect(
		Math.abs(pill.height - 32),
		`status height ${pill.height}`,
	).toBeLessThanOrEqual(1.5);
	const arc = await paintedArc(page, status, "top-left", 12);
	const fillArc = 1 + 11 * (1 - Math.SQRT1_2);
	expect(
		Math.abs(arc - fillArc),
		`status fill arc ${arc} vs ${fillArc}`,
	).toBeLessThanOrEqual(0.75);
	await page.unroute("**/_editor/save");
};
