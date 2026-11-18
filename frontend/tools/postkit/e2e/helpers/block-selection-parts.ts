import type { Page } from "@playwright/test";

export const CALLOUT =
	'<Callout icon="smarty">\n\tA callout with an emoji icon and some prose inside it.\n</Callout>';
export const IMPORT = 'import banner from "./banner.avif";';
export const IMAGE =
	'<Image src={banner} alt="The fixture banner used as a content image">\n\tA caption under the image\n</Image>';

export const component = (page: Page, name: string) =>
	page.locator(`.postkit-content [data-component="${name}"]`).first();

export type PieceInset = {
	left: number;
	right: number;
	edge: number;
	top: number;
	bottom: number;
	ring: boolean;
};

export const pieceInsets = (page: Page): Promise<PieceInset[]> =>
	page.evaluate(() => {
		const { view } = window.__postkit!;
		const { selection, doc } = view.state;
		const blocks: Element[] = [];
		for (let pos = selection.from; pos < selection.to; ) {
			blocks.push(view.nodeDOM(pos) as Element);
			pos += doc.nodeAt(pos)!.nodeSize;
		}
		const pieces = document.querySelectorAll<HTMLElement>(
			".postkit-block-selection > .postkit-block-piece",
		);
		const round = (value: number) => Math.round(value * 10) / 10;
		return Array.from(pieces, (piece, index) => {
			const box = piece.getBoundingClientRect();
			const block = blocks[index].getBoundingClientRect();
			const shadow = getComputedStyle(piece).boxShadow;
			return {
				left: round(block.left - box.left),
				right: round(box.right - block.right),
				edge: round(document.documentElement.clientWidth - box.right),
				top: round(box.top),
				bottom: round(box.bottom),
				ring: shadow.includes("inset"),
			};
		});
	});

export const separated = (insets: PieceInset[]) =>
	insets.slice(1).every((inset, index) => inset.top >= insets[index].bottom);
