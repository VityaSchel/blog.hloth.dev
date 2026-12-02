import { NodeSelection, Selection, type Transaction } from "prosemirror-state";
import { removalRange } from "../chrome/drop-rules";
import { isAlbum, itemPositions, type AlbumRef } from "./carousel";

export const removeAlbum = (tr: Transaction, pos: number) => {
	const node = tr.doc.nodeAt(pos);
	if (!node) return pos;
	const range = removalRange(tr.doc, pos) ?? {
		from: pos,
		to: pos + node.nodeSize,
	};
	tr.delete(range.from, range.to);
	return range.from;
};

export const deleteItems = (
	tr: Transaction,
	pos: number,
	indices: readonly number[],
) => {
	const node = tr.doc.nodeAt(pos);
	if (!isAlbum(node)) return false;
	if (new Set(indices).size >= node.childCount) {
		removeAlbum(tr, pos);
		return true;
	}
	const positions = itemPositions({ pos, node });
	for (const index of [...new Set(indices)].sort((a, b) => b - a))
		tr.delete(positions[index], positions[index] + node.child(index).nodeSize);
	return false;
};

export const removeItems = (
	tr: Transaction,
	album: AlbumRef,
	indices: readonly number[],
) => {
	const emptied = deleteItems(tr, album.pos, indices);
	const after = tr.doc.nodeAt(album.pos);
	if (emptied || !isAlbum(after)) {
		const at = Math.min(album.pos, tr.doc.content.size);
		return tr.setSelection(Selection.near(tr.doc.resolve(at)));
	}
	const next = Math.min(Math.min(...indices), after.childCount - 1);
	const at = itemPositions({ pos: album.pos, node: after })[next];
	return tr.setSelection(NodeSelection.create(tr.doc, at));
};
