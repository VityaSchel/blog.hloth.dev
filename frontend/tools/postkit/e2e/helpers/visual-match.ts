import type { Page } from "@playwright/test";
import { settleFrames } from "./editor";
import { shootBlocks } from "./visual-capture";
import type { RawImage } from "./visual-diff";
import { blockBoxes, PAGE_ROOT, type BlockBox } from "./visual-shots";

export type BlockPair = {
	index: number;
	label: string;
	editor: BlockBox;
	page: BlockBox;
	textMatches: boolean;
};

const union = (boxes: BlockBox[]): BlockBox => {
	const left = Math.min(...boxes.map((box) => box.x));
	const top = Math.min(...boxes.map((box) => box.y));
	const right = Math.max(...boxes.map((box) => box.x + box.width));
	const bottom = Math.max(...boxes.map((box) => box.y + box.height));
	return {
		...boxes[0],
		text: boxes.map((box) => box.text).join(""),
		x: left,
		y: top,
		width: right - left,
		height: bottom - top,
	};
};

export const pairBlocks = (editor: BlockBox[], page: BlockBox[]) => {
	const pairs: BlockPair[] = [];
	const skipped: string[] = [];
	const extra: string[] = [];
	let next = 0;
	for (const block of editor) {
		const emptyLine = !block.text && Boolean(page[next]?.text);
		if (block.editorOnly || emptyLine) {
			skipped.push(block.label);
			continue;
		}
		if (next >= page.length) {
			extra.push(block.label);
			continue;
		}
		const group = [page[next]];
		while (
			group.map((box) => box.text).join("").length < block.text.length &&
			next + group.length < page.length
		)
			group.push(page[next + group.length]);
		const merged = union(group);
		const textMatches = merged.text === block.text;
		next += textMatches ? group.length : 1;
		pairs.push({
			index: pairs.length,
			label: block.label,
			editor: block,
			page: textMatches ? merged : page[next - 1],
			textMatches,
		});
	}
	return { pairs, skipped, extra, unpaired: page.length - next };
};

const fraction = (value: number) => ((value % 1) + 1) % 1;

const phaseOf = (pair: BlockPair) =>
	Math.round(fraction(pair.editor.y - pair.page.y) * 64) / 64;

const padBody = (page: Page, pixels: number) =>
	page.evaluate((value) => {
		document.body.style.paddingTop = value ? `${value}px` : "";
	}, pixels);

export const shootPageInPhase = async (
	readerPage: Page,
	editorBoxes: BlockBox[],
	pairs: BlockPair[],
) => {
	const shots = new Map<number, RawImage>();
	const phases = [...new Set(pairs.map(phaseOf))];
	for (const phase of phases) {
		await padBody(readerPage, phase);
		await settleFrames(readerPage);
		const shifted = pairBlocks(
			editorBoxes,
			await blockBoxes(readerPage, PAGE_ROOT),
		).pairs;
		const members = pairs
			.filter((pair) => phaseOf(pair) === phase)
			.map((pair) => shifted[pair.index]);
		const taken = await shootBlocks(
			readerPage,
			members.map((pair) => pair.page),
		);
		for (const pair of members) shots.set(pair.index, taken.get(pair.page)!);
	}
	await padBody(readerPage, 0);
	await settleFrames(readerPage);
	return shots;
};
