import type { EditorView } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import { GALLERY } from "../media/carousel";
import { isSlotted } from "./block-scope";
import { removalRange } from "./drop-rules";
import { boxOf } from "./slot-box";
import { within } from "./geometry";

export const draggableHost = (doc: PmNode, pos: number) => {
	let at = pos;
	while (removalRange(doc, at) === null && !doc.nodeAt(at)?.isTextblock) {
		const $pos = doc.resolve(at);
		if ($pos.depth === 0 || !isSlotted($pos.parent)) break;
		at = $pos.before();
	}
	const $at = doc.resolve(at);
	return $at.parent.type.name === GALLERY ? $at.before() : at;
};

export const stillAt = (doc: PmNode, pos: number, node: PmNode) =>
	pos >= 0 && pos <= doc.content.size && doc.nodeAt(pos) === node;

export const contains = (doc: PmNode, outer: number, inner: number) =>
	inner > outer && inner < outer + (doc.nodeAt(outer)?.nodeSize ?? 0);

export const pointsElsewhere = (
	view: EditorView,
	held: number,
	hit: number | null,
	x: number,
	y: number,
) => {
	const { doc } = view.state;
	if (hit === null || hit === held) return false;
	if (contains(doc, hit, held) || contains(doc, held, hit)) return false;
	const box = boxOf(view, hit);
	return box !== null && within(box, x, y);
};
