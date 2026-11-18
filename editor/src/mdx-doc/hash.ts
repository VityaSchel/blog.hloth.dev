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

const byKey = ([a]: [string, unknown], [b]: [string, unknown]) =>
	a < b ? -1 : a > b ? 1 : 0;

const sortedKeys = (_key: string, value: unknown) =>
	value && typeof value === "object" && !Array.isArray(value)
		? Object.fromEntries(Object.entries(value).sort(byKey))
		: value;

export const canonicalJson = (value: unknown): string =>
	JSON.stringify(value, sortedKeys);

const cache = new WeakMap<PmNode, string>();

export const nodeHash = (node: PmNode): string => {
	const hit = cache.get(node);
	if (hit) return hit;
	const hash = fnv1a(canonicalJson(stripSpans(node).toJSON()));
	cache.set(node, hash);
	return hash;
};

export const docHash = (doc: PmNode): string =>
	fnv1a(canonicalJson(doc.toJSON()));
