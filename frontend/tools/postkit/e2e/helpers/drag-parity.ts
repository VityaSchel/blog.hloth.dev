import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "./page-source";
import { syncContent } from "./content-sync";
import { scrollThrough, waitForRenders, waitForSaved } from "./editor";
import { showFixture, writeDragFixture } from "./drag-fixture";
import {
	diffShapes,
	EDITOR_SURFACE,
	PAGE_SURFACE,
	shapes,
	type Shape,
} from "./parity";
import { blockLayoutMismatches, pitchMismatches } from "./parity-positions";
import {
	readRealPost,
	realSlug,
	resetRealPost,
	openRealPost,
} from "./real-post";
import { createBaseline } from "blog.hloth.dev-editor/src/mdx-doc/index.ts";
import { sessionDoc } from "blog.hloth.dev-editor/src/host/session.ts";
import { settleLayout } from "./layout-settle";
import { hydrateIslands } from "./hydrate";
import { quarantine } from "./quarantine";

const SHAPE_ITEMS = ":scope > :not(section)";

const pageShapes = async (reader: Page) => {
	try {
		await gotoPage(reader, realSlug, { timeout: 20_000 });
		await hydrateIslands(reader);
		return await shapes(reader, { ...PAGE_SURFACE, items: SHAPE_ITEMS });
	} catch {
		return [];
	}
};

const normalized = (line: string) =>
	line.replace(/^#\d+/, "#").replace(/\[\d+\]/g, "[]");

type Blocks = (Shape | string)[];

const blockPitchMismatches = (editor: Blocks, page: Blocks) => {
	const pairs = editor.flatMap((block, index) => {
		const other = page[index];
		if (typeof block !== "object" || typeof other !== "object") return [];
		if (!block.at || !other.at || !block.box[1] || !other.box[1]) return [];
		return [[block.at, other.at]];
	});
	return pitchMismatches(
		pairs.map(([ours]) => ours),
		pairs.map(([, theirs]) => theirs),
	).map((line) => line.replace(/^case/, "block"));
};

const layoutMismatches = (editor: Blocks, page: Blocks) => [
	...blockLayoutMismatches(editor, page),
	...blockPitchMismatches(editor, page),
];

const editorShapes = async (page: Page) => {
	await waitForRenders(page).catch(() => undefined);
	return shapes(page, { ...EDITOR_SURFACE, items: SHAPE_ITEMS });
};

export const renderMismatches = async (
	page: Page,
	known?: string[],
	layout = false,
) => {
	await waitForSaved(page);
	const reader = await page.context().newPage();
	let fresh = ["not rendered"];
	let all: string[] = [];
	const started = Date.now();
	const patience = known ? 30_000 : 90_000;
	const waiting = () =>
		Date.now() - started < (fresh[0] === "not rendered" ? 90_000 : patience);
	await syncContent(realSlug);
	try {
		await expect
			.poll(
				async () => {
					const rendered = await pageShapes(reader);
					const editor = await editorShapes(page);
					all = [
						...diffShapes(editor, rendered),
						...(layout ? layoutMismatches(editor, rendered) : []),
					].map(normalized);
					fresh = rendered.length
						? all.filter((line) => !known?.includes(line))
						: ["not rendered"];
					return fresh.length === 0 || !waiting();
				},
				{ timeout: 120_000, intervals: [250] },
			)
			.toBe(true)
			.catch(() => undefined);
	} finally {
		await reader.close();
	}
	return { fresh, all };
};

const spanless = (value: unknown): unknown => {
	if (Array.isArray(value)) return value.map(spanless);
	if (!value || typeof value !== "object") return value;
	return Object.fromEntries(
		Object.entries(value)
			.filter(([key]) => key !== "sourceStart" && key !== "sourceEnd")
			.map(([key, entry]) => [key, spanless(entry)]),
	);
};

export const reparsedMatches = async (page: Page) => {
	await waitForSaved(page);
	const editor = await page.evaluate(() =>
		window.__postkit!.view.state.doc.toJSON(),
	);
	const doc = sessionDoc(createBaseline(await readRealPost()));
	return (
		JSON.stringify(spanless(doc.toJSON())) === JSON.stringify(spanless(editor))
	);
};

const openDragFixture = async (page: Page) => {
	await writeDragFixture();
	await openRealPost(page);
	await scrollThrough(page);
	await showFixture(page);
	await settleLayout(page);
	await waitForRenders(page);
	return renderMismatches(page);
};

export const useDragFixture = () => {
	quarantine("firefox-footnote-break");
	let known: string[] = [];
	test.beforeEach(async ({ page }) => {
		const baseline = await openDragFixture(page);
		expect(baseline.fresh).toEqual([]);
		known = baseline.all;
	});
	test.afterEach(({ page }) => resetRealPost(page));
	return {
		known: () => known,
		expectConsistent: async (page: Page, layout = false) =>
			expect({
				parsed: await reparsedMatches(page),
				fresh: (await renderMismatches(page, known, layout)).fresh,
			}).toEqual({ parsed: true, fresh: [] }),
	};
};
