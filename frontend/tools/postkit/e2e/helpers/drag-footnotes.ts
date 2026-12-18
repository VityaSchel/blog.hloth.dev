import { expect, type Locator, type Page } from "@playwright/test";
import { waitForSaved } from "./editor";
import { centerOf, dragBlock, posOf } from "./drag";
import { componentBlock, listItem } from "./drag-fixture";

const SOURCES: Record<string, (page: Page) => Locator> = {
	Image: (page) => componentBlock(page, "Image"),
	Callout: (page) => componentBlock(page, "Callout"),
	"list item": (page) => listItem(page, "Drag second"),
};

const landedLast = (page: Page, pos: number) =>
	page.evaluate((at) => {
		const { doc } = window.__postkit!.view.state;
		let last = { from: -1, to: -1 };
		doc.forEach((node, offset) => {
			const blank = node.type.name === "paragraph" && !node.content.size;
			if (!blank && node.type.name !== "footnotes")
				last = { from: offset, to: offset + node.nodeSize };
		});
		return at >= last.from && at < last.to;
	}, pos);

export const dragTowardFootnotes = async (
	page: Page,
	check: (label: string) => Promise<void>,
) => {
	const section = page.locator(".postkit-content section.footnotes");
	const definitions = section.locator("li");
	for (const [name, source] of Object.entries(SOURCES))
		for (const [aim, target] of [
			["first", definitions.first()],
			["last", definitions.last()],
		] as const) {
			const label = `${name} → ${aim} definition`;
			const { line } = await dragBlock(page, source(page), () =>
				centerOf(target),
			);
			const box = (await section.boundingBox())!;
			expect(line, label).not.toBeNull();
			expect(line!.y, label).toBeLessThanOrEqual(box.y + 1);
			await waitForSaved(page);
			expect(await landedLast(page, await posOf(source(page))), label).toBe(
				true,
			);
			await check(label);
		}
};
