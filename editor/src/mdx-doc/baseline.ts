import type { Root, RootContent } from "mdast";
import { Fragment, type Node as PmNode } from "prosemirror-model";
import { parseMdx } from "./processor";
import { blocksFrom, HIDDEN_TYPES } from "./from-mdast";
import { hoisted, withFootnotes } from "./from-mdast/footnotes";
import { schema } from "./schema";
import { declarationsOf, type Declarations } from "./declarations";
import { nodeHash } from "./hash";
import { markersOf, type Markers } from "./serialize/markers";
import { span } from "./serialize/edits";
import { learnDefinitions } from "./serialize/defined";

type Frontmatter = { raw: string; fenced: string; end: number };

export type Origin = { hash: string; text: string };

export type KnownState = {
	doc: PmNode;
	frontmatter: string | null;
	source: string;
	lineage?: (Origin | undefined)[];
};

export type BaselineBlock = {
	node: PmNode;
	origin?: Origin;
	mdast: RootContent;
	start: number;
	end: number;
	preamble: string;
};

export type Baseline = {
	source: string;
	frontmatter: Frontmatter | null;
	blocks: BaselineBlock[];
	trailing: string;
	declarations: Declarations;
	markers: Markers;
	known?: KnownState[];
};

const frontmatterOf = (tree: Root, source: string): Frontmatter | null => {
	const yaml = tree.children.find((node) => node.type === "yaml");
	if (!yaml || yaml.type !== "yaml") return null;
	const { start, end } = span(yaml);
	return { raw: yaml.value, fenced: source.slice(start, end), end };
};

const originsOf = (
	blocks: BaselineBlock[],
	source: string,
	lineage?: (Origin | undefined)[],
): (Origin | undefined)[] => {
	if (lineage)
		return lineage.length === blocks.length
			? lineage
			: blocks.map(() => undefined);
	return blocks.map((block) => ({
		hash: nodeHash(block.node),
		text: source.slice(block.start, block.end),
	}));
};

export const createBaseline = (
	source: string,
	lineage?: (Origin | undefined)[],
): Baseline => {
	const tree = parseMdx(source);
	learnDefinitions(source, tree);
	const frontmatter = frontmatterOf(tree, source);
	const blocks: BaselineBlock[] = [];
	let cursor = frontmatter?.end ?? 0;
	for (const mdast of tree.children) {
		if (HIDDEN_TYPES.has(mdast.type)) continue;
		const { start, end } = span(mdast);
		const [node] = blocksFrom([mdast], { source }, true);
		blocks.push({
			node,
			mdast,
			start,
			end,
			preamble: source.slice(cursor, start),
		});
		cursor = end;
	}
	const origins = originsOf(blocks, source, lineage);
	blocks.forEach((block, index) => (block.origin = origins[index]));
	return {
		source,
		frontmatter,
		blocks: hoisted(blocks, (block) => block.node),
		trailing: source.slice(cursor),
		declarations: declarationsOf(tree),
		markers: markersOf(tree.children, source),
	};
};

export const docFromBaseline = (baseline: Baseline): PmNode =>
	schema.nodes.doc.create(
		null,
		Fragment.fromArray(
			withFootnotes(baseline.blocks.map((block) => block.node)),
		),
	);
