import type { Page } from "@playwright/test";
import { rm } from "node:fs/promises";
import path from "node:path";
import { settleFrames } from "./editor";
import { basePort, frontendRoot } from "./paths";
import {
	compareRaw,
	diffImage,
	withinTolerance,
	writePng,
	type RawImage,
} from "./visual-diff";
import { shootBlocks } from "./visual-capture";
import { pairBlocks, shootPageInPhase, type BlockPair } from "./visual-match";
import { blockBoxes, EDITOR_ROOT, PAGE_ROOT, type Theme } from "./visual-shots";

export const VISUAL_OUT = path.join(
	frontendRoot,
	"test-results",
	String(basePort()),
	"visual-parity",
);

export type BlockVerdict = {
	label: string;
	ratio: number;
	size: string;
	textMatches: boolean;
	pass: boolean;
	files: string[];
};

export const setTheme = async (page: Page, colorScheme: Theme) => {
	await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
	await settleFrames(page);
	await settleFrames(page);
};

const slug = (pair: BlockPair) =>
	`${String(pair.index).padStart(3, "0")}-${pair.label
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "")
		.slice(0, 32)}`;

const sizeOf = (image: RawImage) => `${image.width}x${image.height}`;

export const compareSurfaces = async (
	editorPage: Page,
	readerPage: Page,
	set: string,
) => {
	await rm(path.join(VISUAL_OUT, set), { recursive: true, force: true });
	const editorBoxes = await blockBoxes(editorPage, EDITOR_ROOT);
	const { pairs, skipped, extra, unpaired } = pairBlocks(
		editorBoxes,
		await blockBoxes(readerPage, PAGE_ROOT),
	);
	const editorShots = await shootBlocks(
		editorPage,
		pairs.map((pair) => pair.editor),
	);
	const pageShots = await shootPageInPhase(readerPage, editorBoxes, pairs);
	const writes: Promise<unknown>[] = [];
	const verdicts: BlockVerdict[] = pairs.map((pair) => {
		const mine = editorShots.get(pair.editor)!;
		const theirs = pageShots.get(pair.index)!;
		const comparison = compareRaw(mine, theirs);
		const pass = withinTolerance(comparison) && pair.textMatches;
		const base = path.join(VISUAL_OUT, set, slug(pair));
		const files = [`${base}-editor.png`, `${base}-page.png`];
		writes.push(writePng(mine, files[0]), writePng(theirs, files[1]));
		if (!pass) {
			files.push(`${base}-diff.png`);
			writes.push(writePng(diffImage(mine, theirs), files[2]));
		}
		return {
			label: pair.label,
			ratio: Math.round(comparison.ratio * 100_000) / 1000,
			size:
				sizeOf(mine) === sizeOf(theirs)
					? sizeOf(mine)
					: `${sizeOf(mine)} ≠ ${sizeOf(theirs)}`,
			textMatches: pair.textMatches,
			pass,
			files,
		};
	});
	await Promise.all(writes);
	return { verdicts, skipped, extra, unpaired };
};
