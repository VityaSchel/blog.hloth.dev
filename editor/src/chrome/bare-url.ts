import type { Node as PmNode, Slice } from "prosemirror-model";
import { schema } from "../mdx-doc/schema";

const SLICE_MARKER = "data-pm-slice";

const soleText = (slice: Slice): PmNode | null => {
	let { content } = slice;
	while (content.childCount === 1) {
		const only = content.firstChild!;
		if (only.isText) return only;
		if (only.type !== schema.nodes.paragraph) return null;
		content = only.content;
	}
	return null;
};

const sameUrl = (a: string, b: string) =>
	a === b || (URL.canParse(a) && new URL(a).href === new URL(b).href);

const linksOnlyTo = (url: string, { marks }: PmNode) =>
	marks.every(
		(mark) =>
			mark.type === schema.marks.link &&
			!mark.attrs.title &&
			sameUrl(String(mark.attrs.url), url),
	);

export const holdsOnlyUrl = (url: string, html: string, slice: Slice) => {
	if (!html) return true;
	if (html.includes(SLICE_MARKER)) return false;
	const text = soleText(slice);
	return !!text && text.text!.trim() === url && linksOnlyTo(url, text);
};
