import { expect, test } from "@playwright/test";
import {
	settleFrames,
	snapshot,
	syncSelection,
	waitForSaved,
} from "../helpers/editor";
import {
	readRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";
import {
	DEFINITION,
	caretNode,
	definition,
	insertFootnoteAfter,
	reference,
	FOOTNOTE_ANCHOR,
} from "../helpers/footnotes";
import { nearest } from "../helpers/pixel-checks";
import { expectClearCorner, expectCornerBoth } from "../helpers/pixel-panels";
import { PANEL_TIER, type Corner } from "../helpers/styles";
import { quiesce } from "../helpers/settle";

const PLAIN =
	"The above quote is excerpted from Rob Pike's talk during Gopherfest, November 18, 2015.";

test.describe("real post · footnotes", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("c1 · clicking a reference edits its definition through the inspector", async ({
		page,
	}) => {
		const beforeFile = await readRealPost();
		const target = reference(page, "1");
		await target.scrollIntoViewIfNeeded();
		await target.click();
		const inspector = page.getByRole("dialog", { name: "Footnote settings" });
		await expect(inspector).toBeVisible();
		const field = inspector.getByRole("textbox", { name: "Footnote text" });
		await expect(field).toHaveValue(PLAIN);
		await field.click();
		await field.evaluate((element: HTMLTextAreaElement) =>
			element.setSelectionRange(element.value.length, element.value.length),
		);
		await field.pressSequentially(" Edited.");
		await expect(definition(page, "1")).toContainText("2015. Edited.");
		await waitForSaved(page);
		await expect
			.poll(() => readRealPost())
			.toBe(
				beforeFile.replace(
					`[^1]: ${DEFINITION}`,
					`[^1]: ${DEFINITION} Edited.`,
				),
			);
	});

	test("c2 · slash Footnote inserts the next label, types into its definition, and deleting the reference removes it", async ({
		page,
	}) => {
		const beforeFile = await readRealPost();
		await insertFootnoteAfter(page, FOOTNOTE_ANCHOR);
		await expect(reference(page, "4")).toBeVisible();
		await expect(definition(page, "4")).toHaveCount(1);
		expect(await caretNode(page)).toMatchObject({
			type: "footnoteDefinition",
			identifier: "4",
		});
		await page.keyboard.type("Second note.");
		await expect(definition(page, "4")).toContainText("Second note.");
		await waitForSaved(page);
		await expect
			.poll(() => readRealPost())
			.toContain(`${FOOTNOTE_ANCHOR}[^4]\n`);
		const written = await readRealPost();
		expect(written.endsWith("\n\n[^4]: Second note.\n")).toBe(true);
		expect(
			written
				.replace(`${FOOTNOTE_ANCHOR}[^4]`, FOOTNOTE_ANCHOR)
				.replace("\n[^4]: Second note.\n", ""),
		).toBe(beforeFile);

		const target = reference(page, "4");
		await target.scrollIntoViewIfNeeded();
		await target.click();
		await syncSelection(page);
		expect((await snapshot(page)).selection.type).toBe("node");
		await page.keyboard.press("Backspace");
		await settleFrames(page);
		await expect(reference(page, "4")).toHaveCount(0);
		await expect(definition(page, "4")).toHaveCount(0);
		await expect(reference(page, "1")).toHaveCount(1);
		await waitForSaved(page);
		await expect.poll(() => readRealPost()).toBe(beforeFile);
	});

	test.describe("at 2x", () => {
		test.use({ deviceScaleFactor: 2 });

		test("c3 · the footnote inspector stays open and is concentric at every corner", async ({
			page,
		}) => {
			const target = reference(page, "1");
			await target.scrollIntoViewIfNeeded();
			await page.clock.install();
			await target.click();
			const inspector = page.getByRole("dialog", { name: "Footnote settings" });
			await expect(inspector).toBeVisible();
			await page.clock.runFor(2000);
			await quiesce(page);
			await expect(inspector).toBeVisible();
			await inspector.screenshot({
				path: test.info().outputPath("footnote-inspector.png"),
			});
			await expect(inspector).toBeVisible();
			expect((await snapshot(page)).selection.type).toBe("node");
			const field = inspector.getByRole("textbox", { name: "Footnote text" });
			const fieldHeight = (await field.boundingBox())!.height;
			expect(fieldHeight).toBeGreaterThanOrEqual(PANEL_TIER.height);
			const corners: [Corner, string, number][] = [
				["top-right", "button", PANEL_TIER.height],
				["bottom-left", "textarea", Math.round(fieldHeight * 100) / 100],
				["bottom-right", "textarea", Math.round(fieldHeight * 100) / 100],
			];
			for (const scheme of ["light", "dark"] as const) {
				await page.emulateMedia({ colorScheme: scheme });
				for (const [corner, css, height] of corners)
					await expectCornerBoth(
						page,
						`footnote ${scheme} ${corner}`,
						inspector,
						await nearest(inspector, css, corner),
						css,
						corner,
						{ ...PANEL_TIER, height },
					);
				await expectClearCorner(
					page,
					`footnote ${scheme} top-left`,
					inspector,
					"top-left",
					PANEL_TIER,
				);
			}
			await page.emulateMedia({ colorScheme: "light" });
			await expect(inspector).toBeVisible();
			await expect(field).toHaveValue(PLAIN);
		});
	});
});
