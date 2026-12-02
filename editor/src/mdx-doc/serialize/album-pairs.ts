import type { Node as PmNode } from "prosemirror-model";
import { canonicalJson, nodeHash } from "../hash";
import { isAlbumName } from "./albums";

const childHashes = (node: PmNode) => node.children.map(nodeHash);

const shared = (a: PmNode, b: PmNode) => {
	const pool = childHashes(b);
	let count = 0;
	for (const hash of childHashes(a)) {
		const at = pool.indexOf(hash);
		if (at < 0) continue;
		pool.splice(at, 1);
		count += 1;
	}
	return count;
};

const sameTag = (a: PmNode, b: PmNode) =>
	a.type === b.type &&
	canonicalJson(a.attrs.attributes) === canonicalJson(b.attrs.attributes);

const affinity = (a: PmNode, b: PmNode) => {
	if (!isAlbumName(a) || !isAlbumName(b)) return 1;
	const overlap = shared(a, b) / Math.max(1, b.childCount);
	return 1 + (sameTag(a, b) ? 2 : 0) + overlap;
};

export const bestPairs = (
	current: PmNode[],
	baseline: PmNode[],
	matches: (a: PmNode, b: PmNode) => boolean,
): [number, number][] => {
	const score = (i: number, j: number) =>
		matches(baseline[j], current[i]) ? affinity(current[i], baseline[j]) : 0;
	const table = Array.from({ length: current.length + 1 }, () =>
		new Array<number>(baseline.length + 1).fill(0),
	);
	for (let i = current.length - 1; i >= 0; i -= 1)
		for (let j = baseline.length - 1; j >= 0; j -= 1) {
			const take = score(i, j);
			table[i][j] = Math.max(
				take ? take + table[i + 1][j + 1] : 0,
				table[i + 1][j],
				table[i][j + 1],
			);
		}
	const pairs: [number, number][] = [];
	let i = 0;
	let j = 0;
	while (i < current.length && j < baseline.length) {
		const take = score(i, j);
		if (take && table[i][j] === take + table[i + 1][j + 1]) {
			pairs.push([i, j]);
			i += 1;
			j += 1;
		} else if (table[i + 1][j] >= table[i][j + 1]) i += 1;
		else j += 1;
	}
	return pairs;
};
