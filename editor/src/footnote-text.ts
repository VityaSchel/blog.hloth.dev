import type { Transaction } from "prosemirror-state";
import { Fragment, type Node as PmNode } from "prosemirror-model";
import { schema } from "./mdx-doc/schema";
import { sourceOf } from "./mdx-doc/glyphs";

const BLOCK_SEPARATOR = "\n\n";

type Glyph = { char: string; from: number; to: number; editable: boolean };

const glyphsOf = (definition: PmNode, start: number): Glyph[] => {
	const glyphs: Glyph[] = [];
	definition.descendants((node, offset) => {
		const pos = start + offset;
		if (node.isTextblock && glyphs.length)
			for (const char of BLOCK_SEPARATOR)
				glyphs.push({ char, from: pos, to: pos, editable: false });
		if (node.isText) {
			const source = sourceOf(node);
			const exact = source.length === node.text!.length;
			for (let index = 0; index < source.length; index += 1)
				glyphs.push({
					char: source[index],
					from: pos + (exact ? index : 0),
					to: pos + (exact ? index + 1 : node.nodeSize),
					editable: exact,
				});
		}
		if (node.type === schema.nodes.hardBreak)
			glyphs.push({ char: "\n", from: pos, to: pos + 1, editable: false });
		return true;
	});
	return glyphs;
};

export const definitionText = (definition: PmNode): string =>
	glyphsOf(definition, 0)
		.map((glyph) => glyph.char)
		.join("");

const commonPrefix = (a: string, b: string) => {
	let length = 0;
	while (length < a.length && length < b.length && a[length] === b[length])
		length += 1;
	return length;
};

const commonSuffix = (a: string, b: string, limit: number) => {
	let length = 0;
	while (
		length < limit &&
		a[a.length - 1 - length] === b[b.length - 1 - length]
	)
		length += 1;
	return length;
};

const paragraphs = (text: string) =>
	text
		.split(/\n{2,}/)
		.map((part) => part.trim())
		.filter(Boolean)
		.map((part) =>
			schema.nodes.paragraph.create(
				null,
				part
					.split("\n")
					.flatMap((line, index) => [
						...(index ? [schema.nodes.hardBreak.create()] : []),
						...(line ? [schema.text(line)] : []),
					]),
			),
		);

export const definitionContent = (text: string): Fragment => {
	const blocks = paragraphs(text);
	return Fragment.from(
		blocks.length ? blocks : schema.nodes.paragraph.create(),
	);
};

export const replaceDefinitionText = (
	tr: Transaction,
	pos: number,
	text: string,
): Transaction => {
	const definition = tr.doc.nodeAt(pos)!;
	const glyphs = glyphsOf(definition, pos + 1);
	const before = glyphs.map((glyph) => glyph.char).join("");
	if (before === text) return tr;
	const prefix = commonPrefix(before, text);
	const suffix = commonSuffix(
		before,
		text,
		Math.min(before.length, text.length) - prefix,
	);
	const removed = glyphs.slice(prefix, glyphs.length - suffix);
	const inserted = text.slice(prefix, text.length - suffix);
	const left = glyphs[prefix - 1];
	const right = glyphs[prefix];
	const at = left?.editable ? left.to : right?.editable ? right.from : null;
	const plain =
		at !== null &&
		!inserted.includes("\n") &&
		removed.every((glyph) => glyph.editable);
	if (!plain)
		return tr.replaceWith(
			pos + 1,
			pos + definition.nodeSize - 1,
			definitionContent(text),
		);
	const from = removed[0]?.from ?? at;
	const to = removed.at(-1)?.to ?? from;
	return inserted ? tr.insertText(inserted, from, to) : tr.delete(from, to);
};
