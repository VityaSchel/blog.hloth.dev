import type { Node as PmNode } from "prosemirror-model";
import type { Baseline, KnownState } from "../baseline";

const LIMIT = 32;

export const recall = (
	baseline: Baseline,
	doc: PmNode,
	frontmatter: string | null,
): KnownState | null =>
	baseline.known?.find(
		(state) => state.frontmatter === frontmatter && state.doc.eq(doc),
	) ?? null;

export const remember = (
	next: Baseline,
	previous: Baseline | null,
	state: KnownState,
): Baseline => {
	const older = (previous?.known ?? []).filter(
		(known) =>
			known.frontmatter !== state.frontmatter || !known.doc.eq(state.doc),
	);
	next.known = [state, ...older].slice(0, LIMIT);
	return next;
};
