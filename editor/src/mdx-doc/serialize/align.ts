import type { Node as PmNode } from "prosemirror-model";
import { nodeHash } from "../hash";
import { isAlbumName, isImageForm, isVideoForm } from "./albums";
import { bestPairs } from "./album-pairs";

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
	(isImageForm(a) && isImageForm(b)) ||
	(isVideoForm(a) && isVideoForm(b));

const positional = (
	current: PmNode[],
	baseline: PmNode[],
): [number, number][] =>
	current.flatMap((node, offset) =>
		baseline[offset] && sameKind(baseline[offset], node)
			? [[offset, offset] as [number, number]]
			: [],
	);

const pairRun = (
	current: PmNode[],
	baseline: PmNode[],
	pairs: (Pair | null)[],
	from: [number, number],
	to: [number, number],
) => {
	const currentRun = current.slice(from[0], to[0]);
	const baselineRun = baseline.slice(from[1], to[1]);
	const albums = currentRun.some(isAlbumName) && baselineRun.some(isAlbumName);
	const matched = albums
		? bestPairs(currentRun, baselineRun, sameKind)
		: positional(currentRun, baselineRun);
	for (const [i, j] of matched)
		pairs[from[0] + i] = { index: from[1] + j, kind: "changed" };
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
