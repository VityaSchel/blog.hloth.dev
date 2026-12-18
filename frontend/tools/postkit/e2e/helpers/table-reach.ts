import type { Locator, Page } from "@playwright/test";
import { settleFrames } from "./editor";
import { handleTarget } from "./handles";
import { cell, editorGrid, editorTable, hoverTable } from "./table-edit";
import type { Point } from "./components";

type EdgeSide = "bottom" | "right";
type MenuName = "Row actions" | "Column actions" | "Block actions";

export const REACH_SIDES = {
	"Row actions": { left: "self", right: "table" },
	"Column actions": { top: "self", bottom: "table" },
	"Add row": { top: "table", bottom: "self" },
	"Add column": { left: "table" },
};

export const hoverCell = async (page: Page, row: number, column: number) => {
	const box = (await cell(page, row, column).boundingBox())!;
	await page.mouse.move(box.x + 8, box.y + box.height / 2, { steps: 3 });
	await settleFrames(page);
};

export const openMenu = async (page: Page, name: MenuName) => {
	await page.getByRole("button", { name }).click();
	return page.getByRole("menu", { name });
};

export const hitReach = (target: Locator, reach: number) =>
	target.evaluate((element, reach) => {
		const box = element.getBoundingClientRect();
		const area = getComputedStyle(element, "::before");
		const x = box.left + box.width / 2;
		const y = box.top + box.height / 2;
		const probes: [string, number, number][] = [
			["left", box.left - reach, y],
			["right", box.right + reach, y],
			["top", x, box.top - reach],
			["bottom", x, box.bottom + reach],
		];
		const owner = (hit: Element | null) =>
			!hit
				? "none"
				: element.contains(hit)
					? "self"
					: hit.closest(".postkit-content table")
						? "table"
						: "other";
		return {
			painted: [box.width, box.height].map(Math.round),
			area: [area.width, area.height].map((v) =>
				Math.round(Number.parseFloat(v)),
			),
			hits: Object.fromEntries(
				probes.map(([side, px, py]) => [
					side,
					owner(document.elementFromPoint(px, py)),
				]),
			),
		};
	}, reach);

const ownerAt = (page: Page, point: Point) =>
	page.evaluate(({ x, y }) => {
		const hit = document.elementFromPoint(x, y);
		const button = hit?.closest("button")?.getAttribute("aria-label");
		return (
			button ?? (hit?.closest(".postkit-content table") ? "table" : "other")
		);
	}, point);

const barReach = (page: Page, side: EdgeSide, edge: number) =>
	page
		.getByRole("button", { name: side === "bottom" ? "Add row" : "Add column" })
		.evaluate(
			(element, [side, edge]) => {
				const box = element.getBoundingClientRect();
				const area = getComputedStyle(element, "::before");
				const vertical = side === "bottom";
				const start =
					(vertical
						? box.top + element.clientTop
						: box.left + element.clientLeft) +
					Number.parseFloat(vertical ? area.top : area.left);
				const size = Number.parseFloat(vertical ? area.height : area.width);
				const round = (value: number) => Math.round(value * 10) / 10;
				return [round(start - edge), round(start + size - edge)];
			},
			[side, edge] as const,
		);

export const tableEdge = async (page: Page, side: EdgeSide) => {
	const table = await hoverTable(page);
	const grid = await editorGrid(page);
	const target =
		side === "bottom"
			? { row: grid.length - 1, column: 1 }
			: { row: 1, column: grid[0].length - 1 };
	const edgeCell = cell(page, target.row, target.column);
	const box = (await edgeCell.boundingBox())!;
	const bottom = table.y + table.height;
	const right = box.x + box.width;
	const across =
		side === "bottom" ? box.x + box.width / 2 : box.y + box.height / 2;
	const at = (offset: number): Point =>
		side === "bottom"
			? { x: across, y: bottom + offset }
			: { x: right + offset, y: across };
	await page.mouse.move(at(-2).x, at(-2).y, { steps: 3 });
	await settleFrames(page);
	const now = (await editorTable(page).boundingBox())!;
	const last = (await edgeCell.boundingBox())!;
	const shift =
		side === "bottom"
			? now.y + now.height - bottom
			: last.x + last.width - right;
	const near = (offset: number) => at(offset + shift);
	return {
		cell: target,
		inside: near(-2),
		reach: await barReach(
			page,
			side,
			(side === "bottom" ? bottom : right) + shift,
		),
		owners: {
			inside: await ownerAt(page, near(-2)),
			outside: await ownerAt(page, near(5)),
		},
	};
};

const clickLeftOfRowGrip = async (page: Page, row: number) => {
	await hoverCell(page, row, 0);
	const grip = (await page
		.getByRole("button", { name: "Row actions" })
		.boundingBox())!;
	await page.mouse.click(grip.x - 5, grip.y + grip.height / 2);
	const opened = async (name: MenuName) =>
		page
			.getByRole("menu", { name })
			.waitFor({ timeout: 2_000 })
			.then(
				() => name,
				() => null,
			);
	const menu = (await opened("Row actions")) ?? (await opened("Block actions"));
	await page.keyboard.press("Escape");
	await settleFrames(page);
	return menu;
};

export const rowGripMenus = async (page: Page) => {
	const menus: (MenuName | null)[] = [];
	const rows = (await editorGrid(page)).length;
	for (let row = 0; row < rows; row += 1)
		menus.push(await clickLeftOfRowGrip(page, row));
	return menus;
};

const handleClearance = (page: Page) =>
	editorTable(page).evaluate(() => {
		const handle = document.querySelector('[aria-label="Block actions"]');
		const grip = document.querySelector('[aria-label="Row actions"]');
		if (!handle || !grip) return null;
		const area = getComputedStyle(grip, "::before");
		const reach =
			grip.getBoundingClientRect().left + Number.parseFloat(area.left);
		const box = handle.getBoundingClientRect();
		const round = (value: number) => Math.round(value * 10) / 10;
		return {
			handle: [box.left, box.right].map(round),
			grip: round(reach),
			gap: round(reach - box.right),
		};
	});

export const clickTableHandle = async (page: Page) => {
	await hoverCell(page, 0, 0);
	const clearance = await handleClearance(page);
	await openMenu(page, "Block actions");
	const menu = page.getByRole("menu", { name: "Block actions" });
	await menu.waitFor();
	const target = await handleTarget(page);
	const count = await menu.count();
	await page.keyboard.press("Escape");
	return { ...clearance, menu: count, type: target?.type };
};
