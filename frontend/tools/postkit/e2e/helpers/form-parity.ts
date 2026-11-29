import type { Page } from "@playwright/test";
import path from "node:path";
import { settleFrames, waitForRenders } from "./editor";
import { renderedPost } from "./rendered";
import { WIDTHS, shotDirectory, type FormName } from "./image-forms";
import {
	compareRaw,
	diffImage,
	withinTolerance,
	writePng,
} from "./visual-diff";
import { stableShot } from "./visual-capture";
import { boxAt, hideFloating, settledBox } from "./form-shots";
import { setTheme } from "./visual-pairs";
import {
	EDITOR_ROOT,
	PAGE_ROOT,
	quietSurface,
	THEMES,
	VISUAL_HEIGHT,
} from "./visual-shots";

const QUIET = `.postkit-chrome, .postkit-inspector-panel, [data-postkit-handle], .postkit-status, [data-sonner-toaster], .ProseMirror-gapcursor { visibility: hidden !important; } * { caret-color: transparent !important; } *, *::before, *::after { transition: none !important; }`;

export type FormVerdict = {
	set: string;
	ratio: number;
	size: string;
	pass: boolean;
	files: string[];
};

const QUIET_ID = "postkit-form-quiet";

const quietEditor = async (page: Page) => {
	await page.waitForFunction(() => Boolean(window.__postkit));
	await waitForRenders(page);
	await page.keyboard.press("Escape");
	await page.evaluate(
		async ({ css, id }) => {
			const view = window.__postkit!.view;
			const { selection } = view.state;
			const base = Object.getPrototypeOf(selection.constructor) as {
				atStart: (doc: unknown) => typeof selection;
			};
			view.dispatch(view.state.tr.setSelection(base.atStart(view.state.doc)));
			(document.activeElement as HTMLElement | null)?.blur();
			getSelection()?.removeAllRanges();
			if (!document.getElementById(id)) {
				const style = document.createElement("style");
				style.id = id;
				style.textContent = css;
				document.head.append(style);
			}
		},
		{ css: QUIET, id: QUIET_ID },
	);
	await page.mouse.move(1, VISUAL_HEIGHT - 1);
	return () =>
		page
			.evaluate((id) => document.getElementById(id)?.remove(), QUIET_ID)
			.catch(() => undefined);
};

const EDITOR_WRAPPERS = [
	'[data-component="Panorama"]',
	'[data-component="Carousel"]',
	'[data-component="Gallery"]',
];
const PAGE_WRAPPERS = [".panorama", ".carousel-items", ".gallery"];

const wrapperCounts = async (page: Page, root: string, wrappers: string[]) => {
	const counts: number[] = [];
	for (const wrapper of wrappers)
		counts.push(await page.locator(`${root} > ${wrapper}`).count());
	return counts.join();
};

const PAGE_CLASS: Record<FormName, string> = {
	Image: "figure:has(picture)",
	Panorama: ".panorama",
	Carousel: ".carousel-items",
	Gallery: ".gallery",
};

const fraction = (value: number) => ((value % 1) + 1) % 1;

const verdictAt = async (
	page: Page,
	reader: Page,
	form: FormName,
	index: number,
	stem: string,
): Promise<Omit<FormVerdict, "set">> => {
	const editorCss = `${EDITOR_ROOT} > [data-component="${form}"]`;
	const pageCss = `${PAGE_ROOT} > ${PAGE_CLASS[form]}`;
	const editorBox = await settledBox(page, editorCss, index);
	const loose = await boxAt(reader, pageCss, index);
	const phase = Math.round(fraction(editorBox.y - loose.y) * 64) / 64;
	await reader.evaluate((value) => {
		document.body.style.paddingTop = value ? `${value}px` : "";
	}, phase);
	await hideFloating(reader);
	const pageBox = await settledBox(reader, pageCss, index, false);
	const mine = await stableShot(page, editorBox);
	await hideFloating(reader);
	const theirs = await stableShot(reader, pageBox);
	await reader.evaluate(() => (document.body.style.paddingTop = ""));
	const comparison = compareRaw(mine, theirs);
	const pass = withinTolerance(comparison);
	const files = [`${stem}-editor.png`, `${stem}-page.png`];
	await writePng(mine, files[0]);
	await writePng(theirs, files[1]);
	if (!pass) {
		files.push(`${stem}-diff.png`);
		await writePng(diffImage(mine, theirs), files[2]);
	}
	return {
		ratio: Math.round(comparison.ratio * 100_000) / 1000,
		size: `${mine.width}x${mine.height} / ${theirs.width}x${theirs.height}`,
		pass,
		files,
	};
};

const retryable = ({ pass }: Omit<FormVerdict, "set">) => !pass;

export const formParity = async (
	page: Page,
	form: FormName,
	index: number,
	name: string,
	widths = WIDTHS,
) => {
	const expected = await wrapperCounts(page, EDITOR_ROOT, EDITOR_WRAPPERS);
	const reader = await renderedPost(
		page,
		async (article) =>
			(await wrapperCounts(article.page(), PAGE_ROOT, PAGE_WRAPPERS)) ===
			expected,
	);
	for (let attempt = 0; ; attempt += 1) {
		const quiet = await quietSurface(reader, false).then(
			() => true,
			(error: unknown) => {
				if (attempt >= 2) throw error;
				return false;
			},
		);
		if (quiet) break;
		await reader.waitForLoadState("load");
	}
	const original = page.viewportSize()!;
	const loud = await quietEditor(page);
	const verdicts: FormVerdict[] = [];
	try {
		for (const width of widths)
			for (const theme of THEMES) {
				const set = `${width}-${theme}`;
				const stem = path.join(shotDirectory, `${name}-${set}`);
				const shoot = async () => {
					for (const target of [page, reader]) {
						await target.setViewportSize({ width, height: VISUAL_HEIGHT });
						await setTheme(target, theme);
					}
					await waitForRenders(page);
					await settleFrames(page);
					return verdictAt(page, reader, form, index, stem);
				};
				let verdict: Omit<FormVerdict, "set"> | null = null;
				for (let attempt = 0; !verdict; attempt += 1)
					verdict = await shoot()
						.then((taken) => (retryable(taken) && attempt < 2 ? null : taken))
						.catch(async (error: unknown) => {
							if (attempt >= 2) throw error;
							await reader.waitForLoadState("load");
							await quietSurface(reader, false).catch(() => undefined);
							await page.waitForLoadState("load");
							await quietEditor(page).catch(() => undefined);
							return null;
						});
				verdicts.push({ set, ...verdict });
			}
	} finally {
		await reader.close();
		await loud();
		await page.setViewportSize(original);
		await setTheme(page, "light").catch(() => undefined);
	}
	return verdicts;
};

export const failing = (verdicts: FormVerdict[]) =>
	verdicts
		.filter((verdict) => !verdict.pass)
		.map((verdict) => `${verdict.set} ${verdict.ratio}% ${verdict.size}`);
