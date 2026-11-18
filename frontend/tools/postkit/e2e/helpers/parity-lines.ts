import type { Page } from "@playwright/test";
import { settleFrames } from "./editor";

export const resizeAll = (pages: Page[], width: number) =>
	Promise.all(
		pages.map(async (target) => {
			await target.setViewportSize({ width, height: 900 });
			await settleFrames(target);
		}),
	);

type BlockLines = { label: string; lines: number[] };

type LineArgs = { root: string; items: string };

const countLines = ({ root, items }: LineArgs): BlockLines[] => {
	const TEXT =
		"p, h1, h2, h3, h4, h5, h6, li, td, th, figcaption, dt, dd, pre, summary";
	const IGNORED =
		'.ProseMirror-widget, .ProseMirror-trailingBreak, .ProseMirror-separator, [data-postkit-handle], .postkit-code-chip, .postkit-placeholder, script, style, template, a[aria-label="Link to heading"], .postkit-heading-gap';
	const inlineLevel = (element: Element) => {
		const { display } = getComputedStyle(element);
		return display.startsWith("inline") || display === "contents";
	};
	const ownText = (block: Element) => {
		const texts: Text[] = [];
		const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const parent = node.parentElement;
			if (!parent || !node.textContent?.trim()) continue;
			if (parent.closest(IGNORED)) continue;
			let owner: Element | null = parent;
			while (owner && owner !== block && inlineLevel(owner))
				owner = owner.parentElement;
			if (owner === block || (owner && !block.contains(owner)))
				texts.push(node as Text);
		}
		return texts;
	};
	const bands = (texts: Text[]) => {
		const range = document.createRange();
		const lines: [number, number][] = [];
		for (const text of texts) {
			range.selectNodeContents(text);
			for (const rect of Array.from(range.getClientRects())) {
				if (rect.width < 0.5 || rect.height < 0.5) continue;
				const middle = (rect.top + rect.bottom) / 2;
				const line = lines.find(
					([top, bottom]) => middle > top && middle < bottom,
				);
				if (line) {
					line[0] = Math.min(line[0], rect.top);
					line[1] = Math.max(line[1], rect.bottom);
				} else lines.push([rect.top, rect.bottom]);
			}
		}
		return lines.sort((a, b) => a[0] - b[0]);
	};
	const lineHeight = (style: CSSStyleDeclaration) =>
		Number.parseFloat(style.lineHeight) ||
		Number.parseFloat(style.fontSize) * 1.2;
	const pseudoLines = (block: Element, lines: [number, number][]) => {
		if (!lines.length) return 0;
		const style = getComputedStyle(block);
		const box = block.getBoundingClientRect();
		const half = lineHeight(style) / 2;
		const top =
			box.top +
			Number.parseFloat(style.paddingTop) +
			Number.parseFloat(style.borderTopWidth);
		const bottom =
			box.bottom -
			Number.parseFloat(style.paddingBottom) -
			Number.parseFloat(style.borderBottomWidth);
		return (
			Number(lines[0][0] - top > half) +
			Number(bottom - lines.at(-1)![1] > half)
		);
	};
	const scope = document.querySelector(root);
	if (!scope) throw new Error(`no ${root}`);
	return Array.from(scope.querySelectorAll(items))
		.filter((item) => !item.matches(IGNORED))
		.map((item) => ({
			label: (item.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 48),
			lines: [
				...(item.matches(TEXT) ? [item] : []),
				...Array.from(item.querySelectorAll(TEXT)),
			]
				.filter((block) => !block.closest(IGNORED))
				.flatMap((block) => {
					const texts = ownText(block);
					if (!texts.length) return [];
					const lines = bands(texts);
					return [lines.length + pseudoLines(block, lines)];
				}),
		}))
		.filter((entry) => entry.lines.length > 0);
};

export const lineBoxes = (page: Page, surface: LineArgs) =>
	page.evaluate(countLines, surface);

const lineMismatches = (editor: BlockLines[], rendered: BlockLines[]) => {
	const out: string[] = [];
	const length = Math.max(editor.length, rendered.length);
	for (let index = 0; index < length; index += 1) {
		const mine = editor[index];
		const theirs = rendered[index];
		if (!mine || !theirs || mine.lines.join() !== theirs.lines.join())
			out.push(
				`#${index} ${mine?.label ?? theirs?.label}: editor [${mine?.lines ?? "∅"}] ≠ page [${theirs?.lines ?? "∅"}]`,
			);
	}
	return out;
};

export const SWEEP_WIDTHS = [
	...Array.from({ length: 86 }, (_, index) => 320 + index * 8),
	694,
	1280,
	1600,
];

export const sweepLineBoxes = async (
	page: Page,
	reader: Page,
	surfaces: { editor: LineArgs; page: LineArgs },
	widths = SWEEP_WIDTHS,
) => {
	const out: string[] = [];
	for (const width of widths) {
		await resizeAll([page, reader], width);
		const [editor, rendered] = await Promise.all([
			lineBoxes(page, surfaces.editor),
			lineBoxes(reader, surfaces.page),
		]);
		out.push(
			...lineMismatches(editor, rendered).map((line) => `${width}px ${line}`),
		);
	}
	return out;
};
