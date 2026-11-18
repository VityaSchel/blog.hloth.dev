import type { Locator, Page } from "@playwright/test";
import { settleFrames, waitForSaved } from "./editor";
import { restAtStart } from "./typed-after";
import { readRealPost } from "./real-post";
import {
	centerOf,
	dragBlock,
	lineTarget,
	posOf,
	rangeOf,
	type LineTarget,
} from "./drag";
import { settleLayout } from "./layout-settle";
import {
	CONTAINER_TARGETS,
	componentBlock,
	DRAG_COMPONENTS,
	type DragComponent,
} from "./drag-fixture";
import { renderMismatches, reparsedMatches } from "./drag-parity";

type DropTarget = DragComponent | keyof typeof CONTAINER_TARGETS;

const targetsFor = (source: DragComponent): DropTarget[] => [
	...DRAG_COMPONENTS.filter((name) => name !== source),
	...(Object.keys(CONTAINER_TARGETS) as (keyof typeof CONTAINER_TARGETS)[]),
];

const locate = (page: Page, target: DropTarget): Locator =>
	target in CONTAINER_TARGETS
		? CONTAINER_TARGETS[target as keyof typeof CONTAINER_TARGETS](page).first()
		: componentBlock(page, target as DragComponent);

const listItems = (target: Locator) =>
	target.evaluate((element) => element.querySelectorAll(":scope > li").length);

const opensInside = async (
	source: DragComponent,
	target: DropTarget,
	element: Locator,
) => {
	if (target === "item") return true;
	if (target === "list") return (await listItems(element)) >= 2;
	if (target === "Carousel") return source === "Image" || source === "Video";
	return ["Callout", "Attachments", "quote"].includes(target);
};

type DropResult = { row: string; ok: boolean };

const neighbors = (page: Page, line: LineTarget | null, pos: number | null) =>
	page.evaluate(
		({ line, pos }) => {
			const { doc } = window.__postkit!.view.state;
			const sign = (node: typeof doc | null | undefined) =>
				node
					? JSON.stringify([
							node.type.name,
							Object.entries(node.attrs).filter(
								([key]) => !key.startsWith("source"),
							),
							node.textContent.replace(/\s+/g, " ").trim(),
						])
					: "";
			if (pos !== null) {
				const $pos = doc.resolve(pos);
				const before = $pos.parent.maybeChild($pos.index() - 1);
				const split = before?.type.name === "list" ? before.lastChild : null;
				return { previous: sign(before), split: sign(split), hosts: [] };
			}
			if (!line) return { previous: "", split: "", hosts: [] };
			const parent = line.host === null ? doc : doc.nodeAt(line.host);
			if (!parent) return { previous: "", split: "", hosts: [] };
			const start = line.host === null ? 0 : line.host + 1;
			const hosts: [number, number][] = [];
			parent.forEach((child, offset, index) => {
				if (index === line.index - 1 || index === line.index)
					hosts.push([start + offset, start + offset + child.nodeSize]);
			});
			const previous =
				line.kind === "child"
					? parent.firstChild
					: parent.maybeChild(line.index - 1);
			return { previous: sign(previous), split: "", hosts };
		},
		{ line, pos },
	);

const innerPos = (element: Locator) =>
	element.evaluate((node) => window.__postkit!.view.posAtDOM(node, 0));

const describe = (target: LineTarget | null) =>
	target ? `${target.kind}@${target.host ?? "doc"}:${target.index}` : "none";

const dropOnto = async (
	page: Page,
	known: string[],
	source: DragComponent,
	target: DropTarget,
): Promise<DropResult> => {
	await waitForSaved(page);
	await settleLayout(page);
	const before = await readRealPost();
	const expected = await opensInside(source, target, locate(page, target));
	const from = await posOf(componentBlock(page, source));
	const aim = await innerPos(locate(page, target));
	let shown: LineTarget | null = null;
	let beside = { previous: "", split: "", hosts: [] as [number, number][] };
	let range = { from: -1, to: -1 };
	await dragBlock(
		page,
		componentBlock(page, source),
		() => centerOf(locate(page, target)),
		{
			inspect: async () => {
				shown = await lineTarget(page, from);
				beside = await neighbors(page, shown, null);
				range = await rangeOf(locate(page, target));
			},
		},
	);
	await waitForSaved(page);
	const seen = shown as LineTarget | null;
	const host = seen?.host ?? null;
	const inside = host !== null && host >= range.from && host < range.to;
	const after = await readRealPost();
	const { previous, split } = await neighbors(
		page,
		null,
		await posOf(componentBlock(page, source)),
	);
	const landed = !seen
		? false
		: seen.adjacent
			? after === before
			: previous === beside.previous ||
				(split !== "" && split === beside.previous);
	const snapped =
		expected ||
		(!inside && beside.hosts.some(([start, end]) => aim >= start && aim < end));
	const parsed = await reparsedMatches(page);
	await restAtStart(page);
	await settleFrames(page);
	const { fresh } = await renderMismatches(page, known, true);
	const ok =
		Boolean(seen) &&
		landed &&
		snapped &&
		inside === expected &&
		parsed &&
		!fresh.length;
	const where = landed ? "" : ` [${previous} ≠ ${beside.previous}]`;
	const row = `${source} → ${target} | line=${describe(seen)} | inside=${inside}/${expected} | snapped=${snapped} | landed=${landed}${where} | reparse=${parsed} | render=${fresh.length ? fresh.join("; ") : "same"}`;
	return { row, ok };
};

export const matrixFailures = async (
	page: Page,
	known: string[],
	source: DragComponent,
) => {
	const rows: DropResult[] = [];
	for (const target of targetsFor(source)) {
		rows.push(await dropOnto(page, known, source, target));
		console.log(`[drag] ${rows.at(-1)!.row}`);
	}
	return rows.filter(({ ok }) => !ok).map(({ row }) => row);
};
