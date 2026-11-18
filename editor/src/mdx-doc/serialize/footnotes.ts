import type { Node as PmNode } from "prosemirror-model";
import type { Baseline } from "../baseline";
import { nodeHash } from "../hash";
import { identifierOf, isDefinition } from "../from-mdast/footnotes";
import { alignBlocks, type Pair } from "./align";

type Planned = { node: PmNode; pair: Pair | null };

const TAIL = -2;

const pairDefinitions = (
	definitions: PmNode[],
	baseline: Baseline,
): Planned[] => {
	const known = new Map<string, number>();
	baseline.blocks.forEach((block, index) => {
		if (isDefinition(block.node)) known.set(identifierOf(block.node), index);
	});
	return definitions.map((node) => {
		const index = known.get(identifierOf(node));
		if (index === undefined) return { node, pair: null };
		known.delete(identifierOf(node));
		const same = nodeHash(node) === nodeHash(baseline.blocks[index].node);
		return { node, pair: { index, kind: same ? "same" : "changed" } };
	});
};

const pairMain = (main: PmNode[], baseline: Baseline): Planned[] => {
	const indices = baseline.blocks.flatMap((block, index) =>
		isDefinition(block.node) ? [] : [index],
	);
	const pairs = alignBlocks(
		main,
		indices.map((index) => baseline.blocks[index].node),
	);
	return main.map((node, position) => {
		const pair = pairs[position];
		return { node, pair: pair && { ...pair, index: indices[pair.index] } };
	});
};

const anchorsOf = (planned: Planned[], baseline: Baseline) => {
	const alive = new Set(
		planned.flatMap(({ pair }) => (pair ? [pair.index] : [])),
	);
	const bySource = baseline.blocks
		.map((block, index) => ({ start: block.start, index }))
		.sort((a, b) => a.start - b.start)
		.map(({ index }) => index);
	return (index: number) => {
		for (let at = bySource.indexOf(index) - 1; at >= 0; at -= 1)
			if (alive.has(bySource[at])) return bySource[at];
		return -1;
	};
};

export const planBlocks = (blocks: PmNode[], baseline: Baseline): Planned[] => {
	const main = pairMain(
		blocks.filter((node) => !isDefinition(node)),
		baseline,
	);
	const definitions = pairDefinitions(blocks.filter(isDefinition), baseline);
	const anchorOf = anchorsOf([...main, ...definitions], baseline);
	const anchored = new Map<number, Planned[]>();
	const paired = definitions
		.filter((entry): entry is Planned & { pair: Pair } => entry.pair !== null)
		.sort(
			(a, b) =>
				baseline.blocks[a.pair.index].start -
				baseline.blocks[b.pair.index].start,
		);
	const tail = Math.max(
		-1,
		...baseline.blocks.flatMap((block) =>
			isDefinition(block.node) ? [] : [block.start],
		),
	);
	for (const entry of paired) {
		const { start } = baseline.blocks[entry.pair.index];
		const anchor = start > tail ? TAIL : anchorOf(entry.pair.index);
		anchored.set(anchor, [...(anchored.get(anchor) ?? []), entry]);
	}
	const planned: Planned[] = [];
	const emit = (entry: Planned) => {
		planned.push(entry);
		for (const next of (entry.pair && anchored.get(entry.pair.index)) || [])
			emit(next);
	};
	for (const entry of anchored.get(-1) ?? []) emit(entry);
	main.forEach(emit);
	anchored.get(TAIL)?.forEach(emit);
	return [...planned, ...definitions.filter((entry) => !entry.pair)];
};
