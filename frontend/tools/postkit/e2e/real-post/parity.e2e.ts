import { expect, test } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { openEditor, scrollThrough, settleFrames } from "../helpers/editor";
import {
	diffShapes,
	EDITOR_SURFACE,
	PAGE_SURFACE,
	shapes,
} from "../helpers/parity";
import { openSnapshot } from "../helpers/page-snapshot";
import { keepDocument } from "../helpers/hydrate";
import {
	openRealPost,
	realSlug,
	realSource,
	resetRealPost,
	writeRealPost,
} from "../helpers/real-post";
import {
	compareSurfaces,
	setTheme,
	VISUAL_OUT,
	type BlockVerdict,
} from "../helpers/visual-pairs";
import {
	quietSurface,
	THEMES,
	VISUAL_HEIGHT,
	VISUAL_SCALE,
	VISUAL_WIDTHS,
} from "../helpers/visual-shots";
import { renderableSource } from "../helpers/visual-source";
import { quarantinedCheck } from "../helpers/quarantine";
import {
	FOOTNOTE_BREAK,
	isRobPikeLabel,
	robPikeIndex,
	withoutQuoteMark,
	withoutRobPike,
} from "../helpers/footnote-break";

const ARTICLE = ":scope > :not(section)";

const describeFailure = (verdict: BlockVerdict) =>
	`${verdict.label} · ${verdict.ratio}% · ${verdict.size}${verdict.textMatches ? "" : " · text differs"}`;

test.describe("real post · whole article parity against the page snapshot", () => {
	for (const colorScheme of THEMES)
		test(`j · the unedited article renders like the page in ${colorScheme} mode`, async ({
			page,
			context,
		}) => {
			await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
			await openEditor(page, realSlug);
			await scrollThrough(page);
			await settleFrames(page);
			const reader = await keepDocument(
				page,
				() => openSnapshot(context, { colorScheme }),
				async () => {
					await page.waitForFunction(() => Boolean(window.__postkit));
					await scrollThrough(page);
					await settleFrames(page);
				},
			);
			const editor = await shapes(page, { ...EDITOR_SURFACE, items: ARTICLE });
			const rendered = await shapes(reader, {
				...PAGE_SURFACE,
				items: ARTICLE,
			});
			await reader.close();
			const diff = diffShapes(editor, rendered);
			const excused = quarantinedCheck(page, FOOTNOTE_BREAK);
			expect(editor.length).toBeGreaterThan(80);
			expect({
				blocks: editor.length,
				diff: excused
					? withoutRobPike(diff, robPikeIndex(editor))
					: withoutQuoteMark(diff, robPikeIndex(editor)),
			}).toEqual({ blocks: rendered.length, diff: [] });
		});
});

for (const width of VISUAL_WIDTHS)
	test.describe(`visual parity at ${width}px against the page snapshot`, () => {
		test.use({
			viewport: { width, height: VISUAL_HEIGHT },
			deviceScaleFactor: VISUAL_SCALE,
		});

		test.afterEach(({ page }) => resetRealPost(page));

		for (const theme of THEMES)
			test(`every real-post block looks the same in the editor and on the page at ${width}px, ${theme}`, async ({
				page,
				context,
				browserName,
			}) => {
				test.setTimeout(150_000);
				const { source, dropped } = renderableSource(await realSource());
				test.info().annotations.push({
					type: "editor-only",
					description: `${dropped.length} block(s) missing required data stay out of the page render`,
				});
				await writeRealPost(source);
				await openRealPost(page);
				await quietSurface(page, true);
				const reader = await keepDocument(
					page,
					() => openSnapshot(context),
					async () => {
						await page.waitForFunction(() => Boolean(window.__postkit));
						await quietSurface(page, true);
					},
				);
				await quietSurface(reader, false);
				await setTheme(page, theme);
				await setTheme(reader, theme);
				const set = `${browserName}-${width}-${theme}`;
				const { verdicts, skipped, extra, unpaired } = await compareSurfaces(
					page,
					reader,
					set,
				);
				await reader.close();
				const excused = quarantinedCheck(page, FOOTNOTE_BREAK);
				await writeFile(
					path.join(VISUAL_OUT, set, "report.json"),
					JSON.stringify({ skipped, extra, unpaired, verdicts }, null, "\t"),
				);
				expect(verdicts.length, `${set}: paired blocks`).toBeGreaterThan(40);
				const failures = [
					...extra.map((label) => `${set}: ${label} · only in the editor`),
					...(unpaired ? [`${set}: ${unpaired} page block(s) unpaired`] : []),
					...verdicts
						.filter((entry) => !entry.pass)
						.filter((entry) => !(excused && isRobPikeLabel(entry.label)))
						.map((verdict) => `${set}: ${describeFailure(verdict)}`),
				];
				expect(failures, "blocks whose editor and page pixels differ").toEqual(
					[],
				);
			});
	});
