import type { Node as PmNode } from "prosemirror-model";
import { stripSpans } from "./spans";

export const fnv1a = (input: string): string => {
	let hash = 0x811c9dc5;
	for (let index = 0; index < input.length; index += 1) {
		hash ^= input.charCodeAt(index);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(16).padStart(8, "0");
};

const cache = new WeakMap<PmNode, string>();

export const nodeHash = (node: PmNode): string => {
	const hit = cache.get(node);
	if (hit) return hit;
	const hash = fnv1a(JSON.stringify(stripSpans(node).toJSON()));
	cache.set(node, hash);
	return hash;
};

export const docHash = (doc: PmNode): string =>
	fnv1a(JSON.stringify(doc.toJSON()));
