import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import type { Node as PmNode } from "prosemirror-model";
import { EditorState } from "prosemirror-state";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import { stripSpans } from "../src/mdx-doc/spans";
import { captionText } from "../src/mdx-doc/caption-markdown";
import {
	captionChange,
	captionParagraph,
} from "../src/ui/content/item-caption";

const POSTS = ["i-am-21", "i-have-mold-food-and-i-must-eat"].map(
	(slug) =>
		new URL(
			`../../frontend/src/content/blog/${slug}/index.mdx`,
			import.meta.url,
		),
);

type Cell = { pos: number; start: number; end: number; caption: PmNode };

const captionedCells = (spanned: PmNode) => {
	const cells: Cell[] = [];
	spanned.descendants((node, pos) => {
		if (node.type.name !== "gallery") return true;
		node.forEach((item, offset) => {
			if (item.firstChild?.childCount)
				cells.push({
					pos: pos + 1 + offset,
					start: item.attrs.sourceStart,
					end: item.attrs.sourceEnd,
					caption: stripSpans(item.firstChild),
				});
		});
		return false;
	});
	return cells;
};

const changedSpan = (before: string, after: string) => {
	let head = 0;
	while (head < before.length && before[head] === after[head]) head += 1;
	let tail = 0;
	while (
		tail < before.length - head &&
		before.at(-1 - tail) === after.at(-1 - tail)
	)
		tail += 1;
	return { from: head, to: before.length - tail };
};

const opened = (file: URL) => {
	const source = readFileSync(file, "utf8");
	const baseline = createBaseline(source);
	const spanned = docFromBaseline(baseline);
	const state = EditorState.create({ doc: stripSpans(spanned) });
	return { source, baseline, state, cells: captionedCells(spanned) };
};

for (const file of POSTS)
	describe.skipIf(!existsSync(file))(
		`gallery captions in ${file.pathname.split("/").at(-2)}`,
		() => {
			const { source, baseline, state, cells } = existsSync(file)
				? opened(file)
				: { source: "", baseline: null, state: null, cells: [] };
			const write = (value: (shown: string) => string, cell: Cell) => {
				const tr = captionChange(
					state!,
					cell.pos,
					value(captionText(cell.caption).value),
				);
				return serializeDoc((tr ? state!.apply(tr) : state!).doc, baseline!);
			};

			test("every caption loads as plain Markdown and parses back to itself", () => {
				expect(cells.length).toBeGreaterThan(0);
				for (const { caption } of cells) {
					const shown = captionText(caption);
					expect(shown.code).toBe(false);
					expect(
						captionParagraph(shown.value, caption)!.content.eq(caption.content),
					).toBe(true);
				}
			});

			test("saving an unchanged field writes nothing", () => {
				for (const cell of cells) {
					expect(
						captionChange(state!, cell.pos, captionText(cell.caption).value),
					).toBeNull();
					expect(write((shown) => shown, cell)).toBe(source);
				}
			});

			test("an edit changes only that picture's lines", () => {
				for (const cell of cells) {
					const after = write((shown) => `${shown} (edited)`, cell);
					const { from, to } = changedSpan(source, after);
					expect(from).toBeGreaterThanOrEqual(cell.start);
					expect(to).toBeLessThanOrEqual(cell.end);
					expect(after).toContain(" (edited)");
				}
			});

			test("clearing a caption writes the picture self-closing in place", () => {
				for (const cell of cells) {
					const after = write(() => "", cell);
					const { from, to } = changedSpan(source, after);
					expect(from).toBeGreaterThanOrEqual(cell.start);
					expect(to).toBeLessThanOrEqual(cell.end);
					const tag = after.slice(
						cell.start,
						cell.end - (source.length - after.length),
					);
					expect(tag.trimEnd().endsWith("/>")).toBe(true);
				}
			});
		},
	);
