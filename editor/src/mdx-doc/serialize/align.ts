import type { Node as PmNode } from "prosemirror-model";
import { nodeHash } from "../hash";
import { isAlbumName, isImageForm } from "./albums";

export type Pair = { index: number; kind: "same" | "changed" };

const longestCommonSubsequence = (
	a: string[],
	b: string[],
): [number, number][] => {
	const table: number[][] = Array.from({ length: a.length + 1 }, () =>
		new Array<number>(b.length + 1).fill(0),
	);
	for (let i = a.length - 1; i >= 0; i -= 1)
		for (let j = b.length - 1; j >= 0; j -= 1)
			table[i][j] =
				a[i] === b[j]
					? table[i + 1][j + 1] + 1
					: Math.max(table[i + 1][j], table[i][j + 1]);
	const pairs: [number, number][] = [];
	let i = 0;
	let j = 0;
	while (i < a.length && j < b.length) {
		if (a[i] === b[j]) {
			pairs.push([i, j]);
			i += 1;
			j += 1;
		} else if (table[i + 1][j] >= table[i][j + 1]) i += 1;
		else j += 1;
	}
	return pairs;
};

const sameKind = (a: PmNode, b: PmNode) =>
	(a.type === b.type && a.attrs.name === b.attrs.name) ||
	(isAlbumName(a) && isAlbumName(b)) ||
	(isImageForm(a) && isImageForm(b));

const pairRun = (
	current: PmNode[],
	baseline: PmNode[],
	pairs: (Pair | null)[],
	from: [number, number],
	to: [number, number],
) => {
	const currentRun = current.slice(from[0], to[0]);
	const baselineRun = baseline.slice(from[1], to[1]);
	currentRun.forEach((node, offset) => {
		const candidate = baselineRun[offset];
		if (candidate && sameKind(candidate, node))
			pairs[from[0] + offset] = { index: from[1] + offset, kind: "changed" };
	});
};

export const alignBlocks = (
	current: PmNode[],
	baseline: PmNode[],
): (Pair | null)[] => {
	const pairs: (Pair | null)[] = new Array(current.length).fill(null);
	const matched = longestCommonSubsequence(
		current.map(nodeHash),
		baseline.map(nodeHash),
	);
	let previous: [number, number] = [0, 0];
	for (const [i, j] of matched) {
		pairRun(current, baseline, pairs, previous, [i, j]);
		pairs[i] = { index: j, kind: "same" };
		previous = [i + 1, j + 1];
	}
	pairRun(current, baseline, pairs, previous, [
		current.length,
		baseline.length,
	]);
	return pairs;
};
