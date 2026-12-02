import type { Node as PmNode } from "prosemirror-model";
import {
	createBaseline,
	docFromBaseline,
	type Baseline,
	type BaselineBlock,
	type Origin,
} from "../baseline";
import { nodeHash } from "../hash";
import { contentBlocks } from "../to-mdast";
import type { Declarations, Names } from "../declarations";
import { isSwitchedAlbum } from "./albums";
import { planBlocks } from "./footnotes";
import { serializeBlock } from "./block";
import { spliceNode } from "./component";
import { markersOf } from "./markers";
import { keptLayout } from "./moved";
import { rejoinedText, type Neighbor } from "./joins";
import { separateList, type Joined } from "./list-join";
import { orphanedImports, stillMentioned, withoutImports } from "./orphans";
import { declarationText, learn, missingDeclarations } from "./declare";
import { itemTexts } from "./item-texts";
import { recall } from "./known";

type Document = {
	doc: PmNode;
	frontmatter: string | null;
	declarations: Declarations;
};

const frontmatterText = (baseline: Baseline, raw: string | null) => {
	if (raw === null) return "";
	return raw === baseline.frontmatter?.raw
		? baseline.frontmatter.fenced
		: `---\n${raw}\n---`;
};

const twinsOf = (baseline: Baseline) =>
	new Map(
		baseline.blocks.flatMap(({ origin }) =>
			origin ? [[origin.hash, origin]] : [],
		),
	);

const changedText = (
	block: PmNode,
	baseline: Baseline,
	original?: BaselineBlock,
) => {
	const switched = !!original && isSwitchedAlbum(block, original.node);
	if (original?.node.type !== block.type && !switched) {
		const kept = keptLayout(block, baseline.source, itemTexts(baseline));
		if (kept) return kept;
	}
	if (!original) return serializeBlock(block, baseline.markers);
	const markers = markersOf(
		[original.mdast],
		baseline.source,
		baseline.markers,
	);
	return (
		spliceNode(
			block,
			original.mdast,
			baseline.source,
			markers,
			itemTexts(baseline),
		) ?? serializeBlock(block, markers)
	);
};

type Serialized = { source: string; lineage?: (Origin | undefined)[] };

const assemble = (
	document: Document,
	baseline: Baseline,
	planned: ReturnType<typeof planBlocks>,
	orphans: Set<string>,
): Serialized => {
	const defined: Names = { imports: new Set(), definitions: new Set() };
	for (const { pair } of planned)
		if (pair) learn(defined, baseline.blocks[pair.index].preamble);
	learn(defined, baseline.trailing);

	const parts: string[] = [frontmatterText(baseline, document.frontmatter)];
	const lineage: (Origin | undefined)[] = [];
	const alive = new Set(
		planned.flatMap(({ pair }) => (pair ? [baseline.blocks[pair.index]] : [])),
	);
	const twins = twinsOf(baseline);
	let previous: Joined | null = null;
	let before: Neighbor | null = null;
	planned.forEach(({ node: block, pair }) => {
		const original = pair ? baseline.blocks[pair.index] : undefined;
		const { preamble, text: declared } = declarationText(
			original ? withoutImports(original.preamble, orphans) : "\n\n",
			missingDeclarations(block, defined, document.declarations),
		);
		parts.push(preamble, declared);
		const hash = nodeHash(block);
		const origin = original?.origin ?? twins.get(hash);
		lineage.push(origin);
		const own =
			pair?.kind === "same" && original
				? baseline.source.slice(original.start, original.end)
				: origin?.hash === hash
					? origin.text
					: (rejoinedText(block, baseline, alive, original, before) ??
						changedText(block, baseline, original));
		before = { node: block, original };
		const adjacent = !declared && !preamble.trim();
		const text = separateList(adjacent ? previous : null, {
			node: block,
			text: own,
		});
		parts.push(text);
		previous = { node: block, text };
	});
	parts.push(baseline.trailing);
	return { source: parts.join(""), lineage };
};

export const serializeLineage = (
	document: Document,
	baseline: Baseline,
): Serialized => {
	const known = recall(baseline, document.doc, document.frontmatter);
	if (known) return { source: known.source, lineage: known.lineage };
	const blocks = contentBlocks(document.doc);
	const planned = planBlocks(blocks, baseline);
	const orphans = orphanedImports(
		blocks,
		baseline.blocks.map((block) => block.node),
	);
	const draft = assemble(document, baseline, planned, orphans);
	const mentioned = stillMentioned(draft.source, orphans);
	if (!mentioned.size) return draft;
	for (const name of mentioned) orphans.delete(name);
	return assemble(document, baseline, planned, orphans);
};

export const serializeDoc = (doc: PmNode, baseline: Baseline): string =>
	serializeLineage(
		{
			doc,
			frontmatter: baseline.frontmatter?.raw ?? null,
			declarations: baseline.declarations,
		},
		baseline,
	).source;

export { createBaseline, docFromBaseline };
export type { Baseline };
export { serializeBlock } from "./block";
export { alignBlocks } from "./align";
