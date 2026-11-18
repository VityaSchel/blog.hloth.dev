import { expect, test, type Page } from "@playwright/test";
import { readRealPost } from "../helpers/real-post";
import { centerOf, dragBlock } from "../helpers/drag";
import { settleLayout } from "../helpers/layout-settle";
import { settleFrames, waitForRenders, waitForSaved } from "../helpers/editor";
import { useDragFixture } from "../helpers/drag-parity";
import { restAtStart } from "../helpers/typed-after";
import { dropAtEdge, type Edge } from "../helpers/drag-near";
import {
	between,
	CONTAINER_TARGETS,
	componentBlock,
	nestedCallout,
	secondCallout,
	type DragComponent,
} from "../helpers/drag-fixture";

test.use({ viewport: { width: 1280, height: 3200 } });
test.describe.configure({ timeout: 600_000 });

const REFUSED = {
	code: (page: Page) => CONTAINER_TARGETS.code(page).first(),
	table: (page: Page) =>
		page.locator(".postkit-content table", { hasText: "Drag cell" }),
	...Object.fromEntries(
		(["Embed", "Video", "Panorama", "Image"] as DragComponent[]).map((name) => [
			name,
			(page: Page) => componentBlock(page, name),
		]),
	),
};

const CAROUSEL_JOINS: [DragComponent, string][] = [
	["Video", '.postkit-component[data-component="Video"]'],
	["Image", 'img[alt="Drag image"]'],
];

test.describe("real post · drag and drop", () => {
	const { expectConsistent } = useDragFixture();

	test("h · a Callout drops into another Callout's slot", async ({ page }) => {
		await dragBlock(page, componentBlock(page, "Callout"), () =>
			centerOf(secondCallout(page)),
		);
		await waitForSaved(page);
		await expect(
			secondCallout(page).locator(
				'.postkit-component[data-component="Callout"]',
				{
					hasText: "Drag callout text",
				},
			),
		).toHaveCount(1);
		expect(await readRealPost()).toMatch(
			/<Callout icon="jojo">\n\s+(Drag second callout\n\n\s+)?<Callout icon="smarty">Drag callout text<\/Callout>/,
		);
		await expectConsistent(page);
	});

	test("h · an Image drops into the real nested Callout and renders like the page", async ({
		page,
	}) => {
		await dragBlock(page, componentBlock(page, "Image"), () =>
			centerOf(nestedCallout(page).locator(".postkit-run").first()),
		);
		await waitForSaved(page);
		await expect(
			nestedCallout(page).locator('img[alt="Drag image"]'),
		).toHaveCount(1);
		const nested = between(
			await readRealPost(),
			'<Callout icon="smarty">\n',
			"</Callout>\n\n## ",
		);
		expect(nested).toContain('\t<Image src={placeholder1} alt="Drag image">');
		expect(nested).toContain(
			'\tThrtant information.<Callout icon="gpl">**CHANGE MIT!!!**</Callout>',
		);
		await expectConsistent(page);
	});

	test("h · a Video then an Image dropped into the Carousel keep it scrolled to the start", async ({
		page,
	}) => {
		const carousel = componentBlock(page, "Carousel");
		const scroller = page.locator(".postkit-content .carousel-items").last();
		for (const [source, joined] of CAROUSEL_JOINS) {
			await dragBlock(page, componentBlock(page, source), () =>
				centerOf(carousel),
			);
			await waitForSaved(page);
			await waitForRenders(page);
			await settleLayout(page);
			await settleFrames(page);
			await expect(carousel.locator(joined)).toHaveCount(1);
			await restAtStart(page);
			await expect
				.poll(() => scroller.evaluate((element) => element.scrollLeft))
				.toBe(0);
			await expectConsistent(page, true);
		}
		const block = between(await readRealPost(), "<Carousel>", "</Carousel>");
		expect(block).toContain('<Video src={dragClip} alt="Drag video" />');
		expect(block).toContain('<Image src={placeholder1} alt="Drag image">');
	});

	test("h · refused drops snap to the side nearest the pointer", async ({
		page,
	}) => {
		const rows: string[] = [];
		for (const [name, locate] of Object.entries(REFUSED))
			for (const edge of ["top", "bottom"] as Edge[]) {
				const side = await dropAtEdge(
					page,
					componentBlock(page, "RichLink"),
					locate(page),
					edge,
				);
				rows.push(`RichLink → ${name} ${edge} | ${side}`);
				expect({ name, edge, side }).toEqual({
					name,
					edge,
					side: edge === "top" ? "before" : "after",
				});
			}
		console.log(`NEAR SIDE\n${rows.join("\n")}`);
		await expectConsistent(page);
	});
});
