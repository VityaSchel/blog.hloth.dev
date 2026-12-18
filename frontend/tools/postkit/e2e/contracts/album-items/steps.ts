import { expect } from "@playwright/test";
import { settleFrames } from "../../helpers/editor";
import { enterBlockMode } from "../block-selection/page";
import { press } from "../keys";
import type { ContractContext } from "../run";
import { TEXTS, type AlbumKind } from "./source";
import {
	album,
	dragFrom,
	DROP_LINE,
	expectSource,
	itemsOf,
	MARKER,
	MENU,
	otherItems,
	picked,
	undoRedo,
} from "./page";
import {
	click,
	droppedAtGap,
	hit,
	LABEL,
	open,
	openTurnInto,
	REASON,
	toGap,
} from "./actions";
import { pickStaysInView } from "./steps-view";

export const albumItemSteps = (kind: AlbumKind) => ({
	inView: pickStaysInView(kind),

	oneOut: async (context: ContractContext) => {
		const variant = await open(context, kind);
		const { page } = variant;
		await dragFrom(
			page,
			hit(page, kind, 1),
			toGap(page),
			droppedAtGap(page, 1),
		);
		await undoRedo(variant, "one-out");
	},

	severalOut: async (context: ContractContext) => {
		const variant = await open(context, kind);
		const { page } = variant;
		await click(page, kind, 0);
		await click(page, kind, 2, "Shift");
		await expect(picked(page, kind), "⇧-click picks the run").toHaveCount(3);
		await click(page, kind, 1, "ControlOrMeta");
		await expect(picked(page, kind), "⌘-click drops one").toHaveCount(2);
		await expect(itemsOf(page, kind).nth(1)).not.toHaveClass(/is-picked/);
		await dragFrom(
			page,
			hit(page, kind, 2),
			toGap(page),
			droppedAtGap(page, 2),
		);
		await undoRedo(variant, "two-out");
	},

	keys: async (context: ContractContext) => {
		const variant = await open(context, kind);
		const { page } = variant;
		await click(page, kind, 0);
		await press(page, "carousel.extendRight");
		await expect(picked(page, kind)).toHaveCount(2);
		await press(page, "carousel.extendRight");
		await expect(picked(page, kind)).toHaveCount(3);
		await press(page, "carousel.extendLeft");
		await expect(picked(page, kind)).toHaveCount(2);
		await press(page, "carousel.selectAll");
		await expect(picked(page, kind)).toHaveCount(3);
		await press(page, "carousel.selectParent");
		await expect(album(page, kind)).toHaveClass(/is-selected/);
		await expect(picked(page, kind)).toHaveCount(0);
		await click(page, kind, 0);
		await press(page, "carousel.extendRight");
		await press(page, "carousel.removeItem");
		await undoRedo(variant, "removed");
	},

	intoOther: async (context: ContractContext) => {
		const variant = await open(context, kind);
		const { page } = variant;
		const target = otherItems(page, kind).nth(1);
		await dragFrom(
			page,
			hit(page, kind, 1),
			async () => {
				await target.evaluate((node) =>
					node.scrollIntoView({ block: "center" }),
				);
				await settleFrames(page);
				const box = (await target.boundingBox())!;
				return {
					x: box.x + Math.min(24, box.width / 4),
					y: box.y + box.height / 2,
				};
			},
			async () => {
				await expect(
					page.locator(MARKER),
					"the item line marks the spot",
				).toBeVisible();
				await expect(page.locator(DROP_LINE)).toHaveCount(0);
			},
		);
		await undoRedo(variant, "into-other");
	},

	allOut: async (context: ContractContext) => {
		const variant = await open(context, kind);
		const { page } = variant;
		await click(page, kind, 0);
		await press(page, "carousel.selectAll");
		await expect(picked(page, kind)).toHaveCount(3);
		await dragFrom(
			page,
			hit(page, kind, 0),
			toGap(page),
			droppedAtGap(page, 3),
		);
		await undoRedo(variant, "all-out");
	},

	turnInto: async (context: ContractContext) => {
		const variant = await open(context, kind);
		const { page } = variant;
		await enterBlockMode(page, TEXTS.after);
		await press(page, "block.next");
		await press(page, "block.extendDown");
		await openTurnInto(page);
		await page
			.getByRole("menu", { name: "Turn into" })
			.getByRole("menuitemradio", { name: LABEL[kind] })
			.click();
		await expect(page.locator(MENU)).toBeHidden();
		await undoRedo(variant, "wrap");
	},

	turnIntoDisabled: async (context: ContractContext) => {
		const variant = await open(context, kind);
		const { page } = variant;
		await enterBlockMode(page, TEXTS.after);
		await press(page, "block.extendDown");
		await openTurnInto(page);
		const list = page.getByRole("menu", { name: "Turn into" });
		for (const name of ["Carousel", "Gallery"]) {
			const row = list.getByRole("menuitemradio", { name });
			await expect(row).toHaveAttribute("aria-disabled", "true");
			await expect(row).toHaveAccessibleDescription(REASON);
		}
		await list.getByRole("menuitemradio", { name: "Carousel" }).hover();
		await expect(
			page.locator("[data-hint-tooltip]").filter({ hasText: REASON }),
			"the reason shows on hover",
		).toBeVisible();
		await page.keyboard.press("Escape");
		await page.keyboard.press("Escape");
		await expectSource(variant, "a disabled choice writes nothing");
	},
});
