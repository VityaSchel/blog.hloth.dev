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
import {
	declaredIn,
	referencedBy,
	type Declarations,
	type Names,
} from "../declarations";
import { isSwitchedAlbum } from "./albums";
import { planBlocks } from "./footnotes";
import { serializeBlock } from "./block";
import { spliceNode } from "./component";
import { markersOf } from "./markers";
import { keptLayout } from "./moved";
import { rejoinedText, type Neighbor } from "./joins";
import { separateList, type Joined } from "./list-join";
import { orphanedImports, stillMentioned, withoutImports } from "./orphans";
import { placeImports } from "./import-order";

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

const learn = (defined: Names, text: string) => {
	const found = declaredIn(text);
	for (const key of found.imports) defined.imports.add(key);
	for (const key of found.definitions) defined.definitions.add(key);
};

const missingDeclarations = (
	block: PmNode,
	defined: Names,
	known: Declarations,
) => {
	const needed = referencedBy(block);
	const collect = (kind: keyof Declarations) => {
		const lines: string[] = [];
		for (const identifier of needed[kind]) {
			const line = known[kind].get(identifier);
			if (line === undefined || defined[kind].has(identifier)) continue;
			lines.push(line);
			defined[kind].add(identifier);
		}
		return lines;
	};
	const imports = collect("imports");
	const definitions = collect("definitions");
	return { imports, definitions, order: [...needed.imports] };
};

const IMPORT_TAIL = /(?:^|\n)import\s[^\n]*\n\n$/;

const declarationText = (
	preamble: string,
	missing: ReturnType<typeof missingDeclarations>,
) => {
	const placed = missing.imports.length
		? placeImports(preamble, missing.imports, missing.order)
		: null;
	const head = placed?.preamble ?? preamble;
	const imports = placed?.imports ?? missing.imports;
	const groups = [imports, missing.definitions].filter((lines) => lines.length);
	if (!groups.length) return { preamble, text: "" };
	const grouped = !placed && imports.length > 0 && IMPORT_TAIL.test(head);
	return {
		preamble: grouped ? head.slice(0, -1) : head,
		text: `${groups.map((lines) => lines.join("\n")).join("\n\n")}\n\n`,
	};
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
		const kept = keptLayout(block, baseline.source);
		if (kept) return kept;
	}
	if (!original) return serializeBlock(block, baseline.markers);
	const markers = markersOf(
		[original.mdast],
		baseline.source,
		baseline.markers,
	);
	return (
		spliceNode(block, original.mdast, baseline.source, markers) ??
		serializeBlock(block, markers)
	);
};

type Serialized = { source: string; lineage: (Origin | undefined)[] };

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
