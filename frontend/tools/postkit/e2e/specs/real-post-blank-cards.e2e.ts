import { expect, test } from "@playwright/test";
import { syncSelection, waitForSaved } from "../helpers/editor";
import {
	caretAtParagraphEnd,
	readRealPost,
	realSource,
	resetRealPost,
	writeRealPost,
	openRealPost,
} from "../helpers/real-post";
import { PLACEHOLDERS } from "../helpers/placeholders";
import { shootPlaceholder } from "../helpers/placeholder-pixels";
import {
	NO_ALT,
	OWN_BLANKS,
	cardOf,
	centerBlank,
	centered,
	escapeKnown,
	expectMainAction,
	expectSettings,
	gapCursorInside,
	hintVisibility,
	leaveItemList,
	leaveSettings,
	selectByBody,
	selectedOn,
} from "../helpers/blank-cards";
import { eachTheme } from "../helpers/visual-shots";

const TARGETS = [NO_ALT, ...PLACEHOLDERS];
const MOD_ENTER = "ControlOrMeta+Enter";
const GROUPS = [
	{ label: "", known: false },
	{ label: " url cards ·", known: true },
];
const inGroup = (known: boolean) => (target: (typeof TARGETS)[number]) =>
	escapeKnown(target) === known;

const fixture = (source: string) =>
	`${source.trimEnd()}\n${TARGETS.map(
		(target) => `\nBefore ${target.name} block.\n\n${target.source}\n`,
	).join("")}\nAfter every blank.\n`;

test.afterEach(({ page }) => resetRealPost(page));

for (const width of [720, 1280, 1600] as const)
	test.describe(`blank cards at ${width} px`, () => {
		test.use({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });

		for (const { label, known } of GROUPS)
			test(`b1 · ${width} ·${label} every blank shows its card, centered, and selecting it shows the key hint without moving it`, async ({
				page,
			}) => {
				test.setTimeout(300_000);
				await writeRealPost(fixture(await realSource()));
				await openRealPost(page);
				await eachTheme(page, async (theme) => {
					for (const target of TARGETS.filter(inGroup(known))) {
						const block = await centerBlank(page, target);
						const card = cardOf(block);
						await expect(card, target.name).toHaveAttribute(
							"data-blank-card",
							target.kind,
						);
						await expect(card).toHaveAccessibleName(`${target.title}, empty`);
						await expect(
							card.getByRole("button", { name: target.action }),
						).toBeVisible();
						expect(await hintVisibility(block), target.name).toBe("hidden");
						expect(await centered(card), target.name).toBeLessThanOrEqual(1);
						const idle = (await card.boundingBox())!;
						await selectByBody(page, block);
						await page.mouse.move(2, 2);
						expect(await hintVisibility(block), target.name).toBe("visible");
						const selected = (await card.boundingBox())!;
						expect(
							Math.abs(selected.width - idle.width),
							target.name,
						).toBeLessThanOrEqual(0.5);
						expect(
							Math.abs(selected.height - idle.height),
							target.name,
						).toBeLessThanOrEqual(0.5);
						await shootPlaceholder(
							page,
							block,
							`card-${target.name}-${width}-${theme}.png`,
						);
						await page.keyboard.press(MOD_ENTER);
						await expectSettings(page, target);
						await leaveSettings(page, target);
					}
				});
			});

		for (const { label, known } of GROUPS)
			test(`b2 · ${width} ·${label} arrows and a gap cursor select each blank, Enter runs its main action and Mod-Enter opens its first missing field`, async ({
				page,
			}) => {
				test.setTimeout(300_000);
				const source = fixture(await realSource());
				await writeRealPost(source);
				await openRealPost(page);
				for (const target of TARGETS.filter(
					(entry) => entry.kind !== "attachments" && inGroup(known)(entry),
				))
					for (const key of ["ArrowDown", "ArrowRight"]) {
						const label = `${target.name} ${key}`;
						await caretAtParagraphEnd(page, `Before ${target.name} block.`);
						await page.keyboard.press(key);
						await syncSelection(page);
						expect(await selectedOn(target.locate(page)), label).toBe(true);
						await page.keyboard.press(MOD_ENTER);
						await expectSettings(page, target);
						await leaveSettings(page, target);
						if (target.kind === "carousel") {
							await leaveItemList(page);
							await caretAtParagraphEnd(page, `Before ${target.name} block.`);
							await page.keyboard.press(key);
							await syncSelection(page);
						}
						expect(await selectedOn(target.locate(page)), label).toBe(true);
						await expectMainAction(page, target, () =>
							page.keyboard.press("Enter"),
						);
						if (target.kind === "settings") await leaveSettings(page, target);
					}
				for (const target of [PLACEHOLDERS[0], NO_ALT].filter(inGroup(known))) {
					await caretAtParagraphEnd(page, `Before ${target.name} block.`);
					expect(await gapCursorInside(target.locate(page))).toBe("gapcursor");
					await expectMainAction(page, target, () =>
						page.keyboard.press("Enter"),
					);
					if (target.kind === "settings") await leaveSettings(page, target);
				}
				await waitForSaved(page);
				expect(await readRealPost(), "the file is byte-identical").toBe(source);
			});
	});

test.describe("blank cards · the real post and filling the missing data", () => {
	test.use({ viewport: { width: 720, height: 900 }, deviceScaleFactor: 2 });

	for (const { label, known } of GROUPS)
		test(`b3 ·${label} the real post's own blank Embed and Carousel select on click and open settings on a second click`, async ({
			page,
		}) => {
			await writeRealPost();
			await openRealPost(page);
			for (const target of OWN_BLANKS.filter(inGroup(known))) {
				const block = await centerBlank(page, target);
				await selectByBody(page, block);
				await cardOf(block).locator("[data-slot=empty-description]").click();
				await expectSettings(page, target);
				await leaveSettings(page, target);
			}
		});

	test("b4 · the button runs the main action: Attachments starts a bullet that saves", async ({
		page,
	}) => {
		await writeRealPost(fixture(await realSource()));
		await openRealPost(page);
		const attachments = PLACEHOLDERS.find(
			(entry) => entry.kind === "attachments",
		)!;
		const block = await centerBlank(page, attachments);
		await cardOf(block).getByRole("button", { name: "Add link" }).click();
		await expect(block).toHaveCount(0);
		await page.keyboard.type("placeholder-file.zip");
		await waitForSaved(page);
		await expect
			.poll(readRealPost)
			.toContain("<Attachments>\n\t- placeholder-file.zip\n</Attachments>");
	});

	test("b5 · a link typed in the card replaces the Embed blank in one undo step", async ({
		page,
	}) => {
		const source = fixture(await realSource());
		await writeRealPost(source);
		await openRealPost(page);
		const block = await centerBlank(page, PLACEHOLDERS[0]);
		await selectByBody(page, block);
		await page.keyboard.press("Enter");
		await page.keyboard.type("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
		await page.keyboard.press("Enter");
		await waitForSaved(page);
		await expect
			.poll(readRealPost)
			.toContain('<Embed url="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />');
		await page.keyboard.press("ControlOrMeta+z");
		await waitForSaved(page);
		await expect.poll(readRealPost).toBe(source);
	});
});
