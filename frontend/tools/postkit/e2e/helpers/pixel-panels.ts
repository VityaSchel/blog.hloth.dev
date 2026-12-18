import { expect, type Locator, type Page } from "@playwright/test";
import {
	arcIndex,
	capture,
	distance,
	expectPixelConcentric,
	measureCorner,
	oriented,
} from "./pixel-corners";
import { paintedBox } from "./pixel-painted";
import { nearest } from "./pixel-checks";
import { openInspector } from "./parity-driver";
import { calloutSettings, escapeAll, imageInspector } from "./real-openers";
import {
	PANEL_TIER,
	expectConcentric,
	geometry,
	type Corner,
	type Tier,
} from "./styles";

const SWITCH_ROW = ".postkit-field.is-inline";
const CLEAR = 10;

const INSPECTOR_CORNERS: [Corner, string][] = [
	["top-right", "button"],
	["bottom-left", SWITCH_ROW],
	["bottom-right", SWITCH_ROW],
];

export const expectCornerBoth = async (
	page: Page,
	label: string,
	surface: Locator,
	control: Locator,
	css: string,
	corner: Corner,
	tier: Tier,
) => {
	expectConcentric(label, await geometry(surface, css, corner), tier);
	expectPixelConcentric(
		await measureCorner(page, label, surface, control, corner, tier),
		tier,
	);
};

export const expectClearCorner = async (
	page: Page,
	label: string,
	surface: Locator,
	corner: Corner,
	tier: Tier,
) => {
	const head = await geometry(surface, "header", corner);
	expect({
		label,
		dx: head.dx,
		dy: head.dy,
		height: head.height,
		padding: head.padding,
		radius: head.radius,
	}).toEqual({
		label,
		dx: tier.padding,
		dy: tier.padding,
		height: tier.height,
		padding: tier.padding,
		radius: tier.radius,
	});
	await page.mouse.move(0, 0);
	const box = (await surface.boundingBox())!;
	const raw = await capture(page, await paintedBox(page, box));
	const at = oriented(raw, corner);
	const s = raw.scale;
	const background = at(
		(tier.padding / 2) * s,
		(tier.padding + tier.height / 2) * s,
	);
	const diagonal = Array.from(
		{ length: Math.ceil((tier.padding + tier.control) * s) },
		(_, t) => at(t, t),
	);
	const arc = arcIndex(diagonal, background);
	const intrusion = diagonal
		.slice(Math.max(arc, 0))
		.findIndex((sample) => distance(sample, background) > CLEAR);
	const radius = Math.round((arc / s / (1 - Math.SQRT1_2)) * 100) / 100;
	expect(
		{ label, radius: Math.abs(radius - tier.radius) <= 1.5, clear: intrusion },
		JSON.stringify({ label, radius, arc }),
	).toEqual({ label, radius: true, clear: -1 });
};

export const expectInspectorCorners = async (
	page: Page,
	label: string,
	surface: Locator,
) => {
	for (const [corner, css] of INSPECTOR_CORNERS) {
		const { height } = await geometry(surface, css, corner);
		const tier =
			css === SWITCH_ROW
				? { ...PANEL_TIER, height: Math.max(PANEL_TIER.height, height) }
				: PANEL_TIER;
		await expectCornerBoth(
			page,
			`${label} ${corner}`,
			surface,
			await nearest(surface, css, corner),
			css,
			corner,
			tier,
		);
	}
	await expectClearCorner(
		page,
		`${label} top-left`,
		surface,
		"top-left",
		PANEL_TIER,
	);
};

const embedInspector = async (page: Page) => {
	const root = page
		.locator('.postkit-content [data-component="Embed"]')
		.first();
	await root.scrollIntoViewIfNeeded();
	return openInspector(page, root, "Embed");
};

const panelRows = (panel: Locator) =>
	panel.evaluate((element) => {
		const body = element.querySelector("[data-slot=inspector-body]") ?? element;
		const rows = Array.from(body.children).filter(
			(child) => child.getBoundingClientRect().height > 0,
		);
		const toggle = (row: Element) =>
			row.matches('[role="switch"]')
				? row
				: row.querySelector('[role="switch"]');
		return rows.slice(1).map((row, index) => {
			const above = rows[index].getBoundingClientRect();
			const box = row.getBoundingClientRect();
			return {
				gap: Math.round((box.top - above.bottom) * 2) / 2,
				expected: 16,
				height: toggle(row) ? Math.round(box.height) : 32,
			};
		});
	});

export const inspectorSpacing = async (page: Page) => {
	const report: Record<string, string[]> = {};
	for (const [name, open] of [
		["Image", imageInspector],
		["Callout", calloutSettings],
		["Embed", embedInspector],
	] as const) {
		const panel = await open(page);
		report[name] = (await panelRows(panel))
			.filter((row) => row.gap !== row.expected || row.height < 32)
			.map((row) => JSON.stringify(row));
		await escapeAll(page, panel);
	}
	return report;
};
