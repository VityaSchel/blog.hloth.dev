import type { Node as PmNode } from "prosemirror-model";
import type { Baseline } from "../baseline";
import { nodeHash } from "../hash";
import { movedText } from "./moved";

export type ItemTexts = (node: PmNode) => string | null;

const MEDIA = new Set(["image", "video"]);

export const isMedia = (node: PmNode) => MEDIA.has(node.type.name);

const mediaOf = (baseline: Baseline) => {
	const found = new Map<string, PmNode[]>();
	const add = (node: PmNode) => {
		const hash = nodeHash(node);
		found.set(hash, [...(found.get(hash) ?? []), node]);
	};
	for (const { node } of baseline.blocks) {
		if (isMedia(node)) add(node);
		node.descendants((child) => {
			if (isMedia(child)) add(child);
			return !isMedia(child);
		});
	}
	return found;
};

const lookups = new WeakMap<Baseline, ItemTexts>();

export const itemTexts = (baseline: Baseline): ItemTexts => {
	const hit = lookups.get(baseline);
	if (hit) return hit;
	let media: Map<string, PmNode[]> | null = null;
	const texts = new Map<string, string | null>();
	const lookup: ItemTexts = (node) => {
		if (!isMedia(node)) return null;
		const hash = nodeHash(node);
		if (!texts.has(hash)) {
			media ??= mediaOf(baseline);
			const found = (media.get(hash) ?? [])
				.map((candidate) => movedText(candidate, baseline.source))
				.find((text) => text !== null);
			texts.set(hash, found ?? null);
		}
		return texts.get(hash)!;
	};
	lookups.set(baseline, lookup);
	return lookup;
};
