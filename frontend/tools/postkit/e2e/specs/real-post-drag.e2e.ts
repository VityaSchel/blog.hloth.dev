import { expect, test } from "@playwright/test";
import { snapshot, waitForSaved } from "../helpers/editor";
import { readRealPost } from "../helpers/real-post";
import { centerOf, dragBlock, dragTracked, posOf } from "../helpers/drag";
import { reparsedMatches, useDragFixture } from "../helpers/drag-parity";
import { dragTowardFootnotes } from "../helpers/drag-footnotes";
import { matrixFailures } from "../helpers/drag-matrix";
import {
	belowItem,
	contentColumn,
	hoverEdge,
	justAbove,
	justBelow,
	midGap,
	pageHeader,
	spans,
} from "../helpers/drag-points";
import {
	between,
	CONTAINER_TARGETS,
	dragWord,
	componentBlock,
	DRAG_COMPONENTS,
	listItem,
	paragraph,
} from "../helpers/drag-fixture";
import { settleSaves } from "../helpers/settle";
import { gateOr } from "../helpers/deep";

const GATE_SOURCES = ["Callout", "Image", "Carousel", "Attachments"] as const;

test.use({ viewport: { width: 1280, height: 3200 } });
test.describe.configure({ timeout: 600_000 });

test.describe("real post · drag and drop", () => {
	const { known, expectConsistent } = useDragFixture();

	test("h · the drop line spans its container and sits mid-gap", async ({
		page,
	}) => {
		const gap = midGap(
			paragraph(page, "Drag anchor"),
			componentBlock(page, "Callout"),
		);
		const tail = paragraph(page, "Drag tail paragraph");
		const { line } = await dragBlock(page, tail, gap.point);
		const column = await contentColumn(page);
		console.log(`[drop-line] ${JSON.stringify({ line, column })}`);
		expect(Math.abs(line!.left - column.left)).toBeLessThanOrEqual(1);
		expect(Math.abs(line!.right - column.right)).toBeLessThanOrEqual(1);
		expect(Math.abs(line!.y - gap.midpoint())).toBeLessThanOrEqual(2);
		await waitForSaved(page);
		expect(
			between(
				await readRealPost(),
				"Drag anchor paragraph.",
				'<Callout icon="smarty">Drag callout text',
			),
		).toBe(
			'Drag anchor paragraph.\n\nDrag tail paragraph.\n\n<Callout icon="smarty">Drag callout text',
		);
		await expectConsistent(page);
	});

	test("h · pointer x picks sibling or child inside a list", async ({
		page,
	}) => {
		const fruit = listItem(page, "Drag fruit");
		const list = CONTAINER_TARGETS.list(page).first();
		const { line: sibling } = await dragBlock(
			page,
			listItem(page, "Drag milk"),
			belowItem(fruit, 4),
		);
		expect(spans(sibling, await list.boundingBox())).toBe(true);
		await waitForSaved(page);
		expect(await readRealPost()).toContain(
			"- Drag fruit\n- Drag milk\n- Drag dairy\n",
		);
		const { line: child } = await dragBlock(
			page,
			listItem(page, "Drag dairy"),
			belowItem(fruit, 40),
		);
		const text = (await fruit.boundingBox())!;
		expect(child!.left).toBeGreaterThanOrEqual(text.x + 20);
		expect(spans(child, text)).toBe(true);
		await waitForSaved(page);
		expect(await readRealPost()).toContain(
			"- Drag fruit\n  - Drag dairy\n- Drag milk\n",
		);
		await expectConsistent(page);
	});

	test("h · a list item dropped outside lists stays a list item", async ({
		page,
	}) => {
		const { shown } = await dragTracked(
			page,
			listItem(page, "Drag second"),
			justBelow(paragraph(page, "Drag anchor")),
		);
		expect(shown).toMatchObject({
			host: null,
			before: "Drag anchor paragraph.",
		});
		await waitForSaved(page);
		const file = await readRealPost();
		expect(file).toContain(
			"Drag anchor paragraph.\n\n1. Drag second\n\n<Callout",
		);
		expect(file).toContain("1. Drag first\n\n> Drag quoted line.");
		await expectConsistent(page);
	});

	test("h · Esc cancels a drag and leaves the file untouched", async ({
		page,
	}) => {
		await waitForSaved(page);
		const before = await readRealPost();
		const { hash } = await snapshot(page);
		const { line, cancelled } = await dragBlock(
			page,
			paragraph(page, "Drag tail paragraph"),
			() => centerOf(paragraph(page, "Drag anchor paragraph")),
			{ cancel: true },
		);
		expect(line).not.toBeNull();
		expect(cancelled).toBeNull();
		await settleSaves(page);
		expect((await snapshot(page)).hash).toBe(hash);
		expect(await readRealPost()).toBe(before);
	});

	test("h · footnotes and the header never take a drop", async ({ page }) => {
		await dragTowardFootnotes(page, async (label) => {
			expect(await reparsedMatches(page), label).toBe(true);
			await expectConsistent(page, true);
		});
		await settleSaves(page);
		const before = await readRealPost();
		const { hash } = await snapshot(page);
		const { line: header } = await dragBlock(
			page,
			paragraph(page, "Drag anchor paragraph"),
			pageHeader(page),
		);
		expect(header).toBeNull();
		await settleSaves(page);
		expect((await snapshot(page)).hash).toBe(hash);
		expect(await readRealPost()).toBe(before);
	});

	test("h · the left 12px of a list or quote drags the whole wrapper", async ({
		page,
	}) => {
		for (const name of ["list", "quote"] as const) {
			const wrapper = CONTAINER_TARGETS[name](page).first();
			expect(await hoverEdge(wrapper)).toBe(await posOf(wrapper));
			const anchor = paragraph(page, "Drag anchor");
			await dragBlock(page, wrapper, justAbove(anchor));
			await waitForSaved(page);
		}
		const file = await readRealPost();
		expect(file).toContain(
			"Drag fixture\n\n- Drag fruit\n- Drag dairy\n- Drag milk\n\n> Drag quoted line.\n\nDrag anchor paragraph.",
		);
		expect(file).toContain(
			"</Attachments>\n\n1. Drag first\n2. Drag second\n\n```",
		);
		await expectConsistent(page);
	});

	for (const source of gateOr(DRAG_COMPONENTS, GATE_SOURCES))
		test(`h · ${source} dragged onto every component and container`, async ({
			page,
		}) => {
			expect(await matrixFailures(page, known(), source)).toEqual([]);
			const file = await readRealPost();
			expect(file).toContain("| Drag cell | x   |");
			expect(file).toContain("```\ndrag code\n```");
		});

	test("h · bold text dragged into a fence loses its marks", async ({
		page,
	}) => {
		await dragWord(
			paragraph(page, "Drag strong words"),
			"strong",
			CONTAINER_TARGETS.code(page),
			"code",
		);
		await waitForSaved(page);
		const file = await readRealPost();
		expect(file).toMatch(/```\ndrag code ?strong\n```/);
		expect(file).toContain("Drag  words.");
	});
});
