import { expect, test, type Page } from "@playwright/test";
import {
	realSlug,
	realSource,
	writeRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";
import { openRendered } from "../helpers/parity";
import { resizeAll, SWEEP_WIDTHS } from "../helpers/parity-lines";

const PROBES = [
	{ text: "Beta closes on", tail: "**strong text[^3]**" },
	{ text: "Gamma closes on", tail: "_italic words[^1]_" },
];

const withProbes = (source: string) => {
	const quotes = PROBES.map(
		({ text, tail }) =>
			`> ${text} a footnote reference inside a mark, ${tail}\n`,
	).join("\n");
	const at = source.search(/^\[\^\d+\]:/m);
	return `${source.slice(0, at)}${quotes}\n${source.slice(at)}`;
};

type ProbeLines = { bands: number; trailing: boolean; height: number };

const probeLines = (page: Page, text: string): Promise<ProbeLines> =>
	page.evaluate((needle) => {
		const paragraph = Array.from(
			document.querySelectorAll("blockquote p"),
		).find((element) => element.textContent?.includes(needle));
		if (!paragraph) throw new Error(`no quote "${needle}"`);
		const style = getComputedStyle(paragraph);
		const box = paragraph.getBoundingClientRect();
		const range = document.createRange();
		const bands: [number, number][] = [];
		const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			range.selectNodeContents(node);
			for (const rect of Array.from(range.getClientRects())) {
				if (rect.width < 0.5 || rect.height < 0.5) continue;
				const middle = (rect.top + rect.bottom) / 2;
				const band = bands.find(
					([top, bottom]) => middle > top && middle < bottom,
				);
				if (band) band[1] = Math.max(band[1], rect.bottom);
				else bands.push([rect.top, rect.bottom]);
			}
		}
		const last = Math.max(...bands.map(([, bottom]) => bottom));
		const bottom = box.bottom - Number.parseFloat(style.paddingBottom);
		return {
			bands: bands.length,
			trailing: bottom - last > Number.parseFloat(style.fontSize) / 2,
			height: Math.round(box.height),
		};
	}, text);

const WIDTHS = [694, 720, ...SWEEP_WIDTHS.filter((width) => width <= 1000)];

test.use({ deviceScaleFactor: 2 });
test.afterEach(({ page }) => resetRealPost(page));

for (const colorScheme of ["light", "dark"] as const)
	test(`c · a quote ending in a marked footnote reference keeps its closing glyph on the line · ${colorScheme}`, async ({
		page,
		context,
	}, testInfo) => {
		test.setTimeout(300_000);
		await writeRealPost(withProbes(await realSource()));
		await page.emulateMedia({ colorScheme });
		await openRealPost(page);
		const reader = await openRendered(context, realSlug, { colorScheme });
		const mismatches: string[] = [];
		for (const width of WIDTHS) {
			await resizeAll([page, reader], width);
			for (const { text } of PROBES) {
				const editor = await probeLines(page, text);
				const rendered = await probeLines(reader, text);
				if (
					editor.trailing ||
					editor.bands !== rendered.bands ||
					Math.abs(editor.height - rendered.height) > 1
				)
					mismatches.push(
						`${width}px ${text}: editor ${JSON.stringify(editor)} page ${JSON.stringify(rendered)}`,
					);
			}
			if (width !== 694 && width !== 720) continue;
			for (const { text } of PROBES)
				for (const [name, target] of [
					["editor", page],
					["page", reader],
				] as const) {
					const quote = target.locator("blockquote", { hasText: text }).first();
					await quote.scrollIntoViewIfNeeded();
					await quote.screenshot({
						path: testInfo.outputPath(
							`quote-mark-${text.split(" ")[0].toLowerCase()}-${width}-${colorScheme}-${name}.png`,
						),
					});
				}
		}
		await reader.close();
		expect(mismatches).toEqual([]);
	});
