import { SKIP, visit } from "unist-util-visit";
import type { RemarkPlugin } from "@astrojs/markdown-remark";
import type { PhrasingContent, Text } from "mdast";
import { GLYPHS, widthAt } from "blog.hloth.dev-editor/src/mdx-doc/glyph-spans";

const skipIndent = (raw: string, index: number, next: string | undefined) => {
	let at = index;
	while (/[\t >]/.test(raw[at] ?? "") && raw[at] !== next) at += 1;
	return at;
};

export const glyphOffsets = (raw: string, value: string): number[] => {
	const glyphs: number[] = [];
	let index = 0;
	for (let at = 0; at < value.length; at += 1) {
		const char = value[at];
		if (raw[index] === "\\" && raw[index + 1] === char) index += 1;
		if (raw[index] === char) {
			index += 1;
			if (char === "\n") index = skipIndent(raw, index, value[at + 1]);
			continue;
		}
		const width = GLYPHS.has(char) ? widthAt(raw, index, char) : 0;
		if (!width) return [];
		glyphs.push(at);
		index += width;
	}
	return index === raw.length ? glyphs : [];
};

const split = (node: Text, glyphs: number[]): PhrasingContent[] => {
	const pieces: PhrasingContent[] = [];
	let at = 0;
	for (const glyph of glyphs) {
		if (glyph > at)
			pieces.push({ type: "text", value: node.value.slice(at, glyph) });
		pieces.push({
			type: "emphasis",
			data: { hName: "span", hProperties: { dataPostkitGlyph: "" } },
			children: [{ type: "text", value: node.value[glyph] }],
		});
		at = glyph + 1;
	}
	if (at < node.value.length)
		pieces.push({ type: "text", value: node.value.slice(at) });
	return pieces;
};

export const remarkGlyphRuns: RemarkPlugin = () => (tree, file) => {
	const source = String(file.value);
	visit(tree, "text", (node, index, parent) => {
		const { start, end } = node.position ?? {};
		if (!parent || index === undefined || start?.offset === undefined) return;
		const raw = source.slice(start.offset, end?.offset);
		const glyphs = glyphOffsets(raw, node.value);
		if (!glyphs.length) return;
		const pieces = split(node, glyphs);
		parent.children.splice(index, 1, ...(pieces as typeof parent.children));
		return [SKIP, index + pieces.length];
	});
};
