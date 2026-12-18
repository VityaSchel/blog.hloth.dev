import { Fragment, type Node as PmNode } from "prosemirror-model";

export const spanAttrs = {
	sourceStart: { default: null },
	sourceEnd: { default: null },
};

const SPAN_ATTRS = Object.keys(spanAttrs);

const spanless = (attrs: Record<string, unknown>) => {
	const next = { ...attrs };
	for (const name of SPAN_ATTRS) if (name in next) next[name] = null;
	return next;
};

export const stripSpans = (node: PmNode): PmNode => {
	if (node.isText) return node;
	const children: PmNode[] = [];
	node.forEach((child) => children.push(stripSpans(child)));
	const unchanged =
		children.every((child, index) => child === node.child(index)) &&
		SPAN_ATTRS.every((name) => (node.attrs[name] ?? null) === null);
	return unchanged
		? node
		: node.type.create(
				spanless(node.attrs),
				Fragment.fromArray(children),
				node.marks,
			);
};
