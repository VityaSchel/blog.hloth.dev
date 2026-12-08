import type { PhrasingContent, Root } from "mdast";
import { Fragment, type Node as PmNode } from "prosemirror-model";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkStringify from "remark-stringify";
import { unified, type Processor } from "unified";
import { inlineFrom } from "./from-mdast/inline";
import { phrasingFrom } from "./to-mdast";
import { serializeBlock } from "./serialize/block";

const FLOW = [
	"blockQuote",
	"codeFenced",
	"codeIndented",
	"definition",
	"headingAtx",
	"htmlFlow",
	"htmlText",
	"labelStartImage",
	"list",
	"setextUnderline",
	"thematicBreak",
	"table",
	"gfmFootnoteDefinition",
	"gfmFootnoteCall",
	"gfmPotentialFootnoteCall",
];

function inlineOnly(this: Processor) {
	const data = this.data();
	(data.micromarkExtensions ??= []).push({ disable: { null: FLOW } });
}

const processorWith = (emphasis: "_" | "*") =>
	unified()
		.use(remarkParse)
		.use(remarkGfm)
		.use(inlineOnly)
		.use(remarkStringify, {
			emphasis,
			strong: "*",
			handlers: { break: () => "\n" },
		})
		.freeze();

const UNDERSCORE = processorWith("_");
const STAR = processorWith("*");
const BLANK = "";
const MARKS = new Set(["strong", "emphasis", "strikethrough", "code", "link"]);
const LOOSE = /\\[!-/:-@[-`{-~]|<https?:\/\/[^\s<>]*>/g;

const plain = (node: PmNode) =>
	(node.isText || node.type.name === "hardBreak") &&
	node.marks.every(
		(mark) => MARKS.has(mark.type.name) || mark.type.name === "glyph",
	);

const mapText = (
	nodes: PhrasingContent[],
	text: (value: string) => PhrasingContent[],
): PhrasingContent[] =>
	nodes.flatMap((node) => {
		if (node.type === "text") return text(node.value);
		if (!("children" in node)) return [node];
		const children = mapText(node.children, text);
		return [{ ...node, children } as PhrasingContent];
	});

const unwrapped = (value: string): PhrasingContent[] => [
	{ type: "text", value: value.replaceAll("\n", " ") },
];

const lines = (value: string): PhrasingContent[] =>
	value
		.replaceAll(BLANK, "")
		.split("\n")
		.flatMap((part, index): PhrasingContent[] => [
			...(index ? [{ type: "break" } as const] : []),
			...(part ? [{ type: "text", value: part } as const] : []),
		]);

const guarded = (value: string) =>
	value
		.trim()
		.split(/\r\n?|\n/)
		.map((line) => (line.trim() ? line : BLANK))
		.join("\n");

export const captionInline = (value: string): PmNode[] => {
	const source = guarded(value);
	if (!source) return [];
	const phrasing = UNDERSCORE.parse(source).children.flatMap(
		(block, index): PhrasingContent[] =>
			block.type === "paragraph"
				? [...(index ? [{ type: "break" } as const] : []), ...block.children]
				: [],
	);
	return inlineFrom(mapText(phrasing, lines), { source });
};

const parsed = (markdown: string) =>
	Fragment.fromArray(captionInline(markdown));

const tidy = (markdown: string) => {
	const reference = parsed(markdown);
	let out = markdown;
	for (const match of [...markdown.matchAll(LOOSE)].reverse()) {
		const [text] = match;
		const bare = text.startsWith("\\") ? text.slice(1) : text.slice(1, -1);
		const at = match.index;
		const next = out.slice(0, at) + bare + out.slice(at + text.length);
		if (parsed(next).eq(reference)) out = next;
	}
	return out;
};

const written = (root: Root) => {
	const text = UNDERSCORE.stringify(root);
	const plainer = text.includes("&#x") ? STAR.stringify(root) : text;
	return plainer.replace(/\n$/, "");
};

export type CaptionText = { value: string; code: boolean };

export const captionText = (
	paragraph: PmNode | null | undefined,
): CaptionText => {
	if (!paragraph?.childCount) return { value: "", code: false };
	const nodes: PmNode[] = [];
	paragraph.forEach((node) => nodes.push(node));
	if (!nodes.every(plain))
		return { value: serializeBlock(paragraph), code: true };
	const children = mapText(phrasingFrom(nodes), unwrapped);
	const root: Root = {
		type: "root",
		children: [{ type: "paragraph", children }],
	};
	return { value: tidy(written(root)), code: false };
};
