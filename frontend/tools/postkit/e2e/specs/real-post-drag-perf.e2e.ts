import { expect, test, type Page } from "@playwright/test";
import { waitForSaved } from "../helpers/editor";
import {
	readRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";
import { settleLayout } from "../helpers/layout-settle";
import { measuredDrag } from "../helpers/drag-perf";
import { expectCleanDrop } from "../helpers/drag-clean";
import { probeShownLines } from "../helpers/drag-schema";
import { belowItem, justBelow } from "../helpers/drag-points";
import { paragraph } from "../helpers/drag-fixture";
import { DEEP } from "../helpers/deep";

test.use({ viewport: { width: 1280, height: 3200 } });
test.describe.configure({ timeout: 300_000 });

const content = (page: Page) => page.locator(".postkit-content");
const calloutWith = (page: Page, text: string) =>
	content(page)
		.locator('.postkit-component[data-component="Callout"]', {
			hasText: text,
		})
		.last();

test.describe("real post · drag performance and schema", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
		await settleLayout(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("d · a 60-step drag stays in budget and the line never outlives the drop", async ({
		page,
	}) => {
		const source = paragraph(page, "Itatur? Quiatae");
		const anchor = paragraph(page, "The following HTML");
		const run = await measuredDrag(page, source, justBelow(anchor));
		await expectCleanDrop(run, source, "The following HTML");
		expect(run.shown?.before).toContain("The following HTML");
		await waitForSaved(page);
		expect(await readRealPost()).toContain("is the lowest.\n\nItatur? Quiatae");
	});

	for (const settle of [true, false])
		test(`d · a Callout dropped ${settle ? "after the line settles" : "right away"} stays in budget`, async ({
			page,
		}) => {
			const callout = calloutWith(page, "силли кет");
			const anchor = paragraph(page, "The following HTML");
			const run = await measuredDrag(page, callout, justBelow(anchor), {
				settle,
			});
			await expectCleanDrop(
				run,
				callout,
				settle ? "The following HTML" : undefined,
			);
			await waitForSaved(page);
		});

	test("d · a paced drop right after passing the H3 item lands on the shown line", async ({
		page,
	}) => {
		const source = paragraph(page, "Itatur? Quiatae");
		const item = content(page).locator("li", { hasText: "H3" }).first();
		const heading = content(page).locator("h4", { hasText: "H4" }).first();
		const run = await measuredDrag(page, source, justBelow(heading), {
			settle: false,
			paced: true,
			via: belowItem(item, 60),
		});
		await expectCleanDrop(run, source);
		await waitForSaved(page);
	});

	for (const paced of [false, true])
		test(`d · at 900px a Callout dropped ${paced ? "paced" : "in a burst"} below another lands on the shown line`, async ({
			page,
		}) => {
			await page.setViewportSize({ width: 1280, height: 900 });
			await settleLayout(page);
			const callout = calloutWith(page, "силли кет");
			const anchor = calloutWith(page, "jsx = react");
			await callout.evaluate((element) =>
				window.scrollBy(0, element.getBoundingClientRect().top - 120),
			);
			const run = await measuredDrag(page, callout, justBelow(anchor), {
				settle: false,
				paced,
			});
			await expectCleanDrop(run, callout);
			await waitForSaved(page);
		});

	for (const [name, locate] of [
		[
			"code block",
			(page: Page) => content(page).locator(".postkit-code").first(),
		],
		[
			"heading",
			(page: Page) => content(page).locator("h2", { hasText: "Paragraph" }),
		],
		["Callout", (page: Page) => calloutWith(page, "силли кет")],
	] as const)
		if (DEEP || name === "Callout")
			test(`g · a dragged ${name} only ever shows lines the schema accepts`, async ({
				page,
			}) => {
				await waitForSaved(page);
				const before = await readRealPost();
				const seen = await probeShownLines(page, locate(page));
				const rejected = seen.filter((shown) => !shown.ok);
				console.log(
					`[drag schema] ${name}: ${seen.length} lines, modes ${[...new Set(seen.map((shown) => `${shown.mode}@${shown.hostType}`))].join(", ")}`,
				);
				expect(seen.length).toBeGreaterThan(50);
				expect(rejected).toEqual([]);
				const hosts = new Set(seen.map((shown) => shown.hostType));
				expect(hosts.has("footnotes")).toBe(false);
				expect(hosts.has("listItem")).toBe(name !== "heading");
				await waitForSaved(page);
				expect(await readRealPost()).toBe(before);
			});
});
