import type { Page } from "@playwright/test";
import { installProbeDom } from "./handle-probe-dom";
import type { Point } from "./components";

export type HandleProbe = {
	label: string;
	type: string;
	kind: string;
	scope: string;
	count: number;
	resolved: string;
	dy: number;
	dx: number;
};

export type BlockCensus = {
	type: string;
	kind: string;
	scope: string;
	group: string;
};

type ProbeApi = {
	size: number;
	census: BlockCensus[];
	prepare: (index: number) => Point;
	read: (index: number) => HandleProbe;
};

declare global {
	interface Window {
		__handleProbe?: ProbeApi;
	}
}

const HANDLE_GAP = 8;
export const TABLE_CLEARANCE = 12;
export const CONTAINERS = [
	"list",
	"blockquote",
	"footnotes",
	"footnoteDefinition",
];

const install = ([gap, containers]: readonly [number, string[]]) => {
	const view = window.__postkit!.view;
	const doc = view.state.doc;
	type PmNode = typeof doc;
	type Block = { pos: number; node: PmNode; frame: number };
	const blocks: Block[] = [];
	const sole = (node: PmNode) =>
		["panorama", "carousel"].includes(node.type.name) && node.childCount === 1;
	const leaf = (node: PmNode) =>
		node.isTextblock ||
		node.type.name === "table" ||
		sole(node) ||
		!node.firstChild?.isBlock;
	const walk = (parent: PmNode, start: number, framed: number | null) =>
		parent.forEach((node, offset, index) => {
			const pos = start + offset;
			const name = node.type.name;
			const container = containers.includes(name);
			if (!container && !(parent.type.name === "listItem" && index === 0))
				blocks.push({ pos, node, frame: framed ?? pos });
			const own = name === "footnoteDefinition" ? (framed ?? pos) : pos;
			if (container || name === "listItem")
				walk(node, pos + 1, container ? own : null);
			else if (!leaf(node)) walk(node, pos + 1, pos);
		});
	walk(doc, 0, null);

	const dom = (pos: number) => view.nodeDOM(pos) as HTMLElement;
	const { textLine, lineBoxCenter, paintedTop, lockedPiece } =
		window.__probeDom!;
	const firstLeaf = (block: Block): Block =>
		block.node.type.name === "listItem" && block.node.firstChild
			? firstLeaf({
					pos: block.pos + 1,
					node: block.node.firstChild,
					frame: block.pos,
				})
			: block;
	const kindOf = (node: PmNode) => {
		if (node.type.name === "thematicBreak") return "middle";
		if (!node.isTextblock || node.type.name === "codeBlock") return "top";
		return "line";
	};
	const expected = (block: Block) => {
		const { node, pos } = firstLeaf(block);
		const element = dom(pos);
		const box = element.getBoundingClientRect();
		const kind = kindOf(node);
		if (kind === "middle") return box.top + box.height / 2;
		if (kind === "top") return paintedTop(element) + 12;
		return lineBoxCenter(element);
	};
	const prepare = (index: number) => {
		const block = blocks[index];
		const outer = dom(block.pos);
		const tall = outer.getBoundingClientRect().height > innerHeight * 0.8;
		outer.scrollIntoView({ block: tall ? "start" : "center" });
		if (tall) scrollBy(0, -120);
		const { node, pos } = firstLeaf(block);
		const element = dom(pos);
		const box = element.getBoundingClientRect();
		const text = node.isTextblock && node.type.name !== "codeBlock";
		const spot = text
			? textLine(element)
			: lockedPiece(element)?.getBoundingClientRect();
		if (spot)
			return {
				x: spot.left + Math.min(spot.width / 2, 30),
				y: spot.top + Math.min(spot.height / 2, 12),
			};
		const top = text ? box.top : paintedTop(element);
		return {
			x: box.left + Math.min(box.width / 2, 40),
			y: top + Math.min(box.height / 2, 12),
		};
	};
	const handles = () =>
		Array.from(document.querySelectorAll<HTMLElement>("[data-postkit-handle]"));
	const read = (index: number) => {
		const block = blocks[index];
		const found = handles();
		const handle = found[0];
		const pos = handle ? Number(handle.dataset.postkitHandle) : -1;
		const box = handle?.getBoundingClientRect();
		const column = view.dom.querySelector(
			":scope > :not(.full-bleed, .postkit-component)",
		);
		const frameLeft = Math.max(
			dom(block.frame).getBoundingClientRect().left,
			column?.getBoundingClientRect().left ?? 0,
		);
		const round = (value: number) => Math.round(value * 10) / 10;
		const item = block.node.type.name === "listItem" ? "item:" : "";
		return {
			label: `${block.node.type.name}@${block.pos} ${block.node.textContent.slice(0, 20)}`,
			type: block.node.type.name,
			kind: `${item}${kindOf(firstLeaf(block).node)}`,
			scope: scopeOf(block),
			count: found.length,
			resolved:
				pos === block.pos
					? "self"
					: `${pos < 0 ? "none" : doc.nodeAt(pos)?.type.name}@${pos}`,
			dy: box ? round((box.top + box.bottom) / 2 - expected(block)) : NaN,
			dx: box ? round(box.right - (frameLeft - gap)) : NaN,
		};
	};
	const scopeOf = (block: Block) =>
		block.frame === block.pos
			? "doc"
			: (doc.nodeAt(block.frame)?.type.name ?? "none");
	const groupOf = (block: Block) => {
		const type = block.node.type.name;
		const scope = scopeOf(block);
		if (type === "codeBlock") return "code";
		if (scope === "list" || type === "listItem") return "lists";
		if (scope === "blockquote") return "quotes";
		if (scope.startsWith("footnote")) return "footnotes";
		const plain =
			block.node.isTextblock || ["table", "thematicBreak"].includes(type);
		return scope === "doc" && plain ? "text" : "components";
	};
	const census = blocks.map((block) => ({
		type: block.node.type.name,
		kind: `${block.node.type.name === "listItem" ? "item:" : ""}${kindOf(firstLeaf(block).node)}`,
		scope: scopeOf(block),
		group: groupOf(block),
	}));
	window.__handleProbe = { size: blocks.length, census, prepare, read };
	return blocks.length;
};

export const installProbe = async (page: Page) => {
	await installProbeDom(page);
	return page.evaluate(install, [HANDLE_GAP, CONTAINERS] as const);
};

export const blockCensus = async (page: Page) => {
	await installProbe(page);
	return page.evaluate(() => window.__handleProbe!.census);
};
