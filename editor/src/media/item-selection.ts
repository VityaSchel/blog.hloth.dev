import {
	NodeSelection,
	Selection,
	SelectionRange,
	type SelectionBookmark,
	type Transaction,
} from "prosemirror-state";
import { Fragment, Slice, type Node as PmNode } from "prosemirror-model";
import type { Mappable } from "prosemirror-transform";
import { isAlbum, itemPositions, type AlbumRef } from "./carousel";
import { removeItems } from "./item-removal";

export type Picked = { album: AlbumRef; indices: number[] };

const near = (doc: PmNode, pos: number) =>
	Selection.near(doc.resolve(Math.max(0, Math.min(pos, doc.content.size))));

const albumOfItem = (doc: PmNode, pos: number): AlbumRef | null => {
	if (pos < 0 || pos > doc.content.size) return null;
	const $pos = doc.resolve(pos);
	if ($pos.depth === 0 || !isAlbum($pos.parent) || !$pos.nodeAfter) return null;
	return { pos: $pos.before(), node: $pos.parent };
};

export class ItemSelection extends Selection {
	readonly album: AlbumRef;

	constructor(
		doc: PmNode,
		album: number,
		readonly indices: readonly number[],
		readonly anchorIndex: number,
		readonly headIndex: number,
	) {
		const node = doc.nodeAt(album)!;
		const positions = itemPositions({ pos: album, node });
		const last = indices[indices.length - 1];
		const $from = doc.resolve(positions[indices[0]]);
		const $to = doc.resolve(positions[last] + node.child(last).nodeSize);
		super($from, $to, [new SelectionRange($from, $to)]);
		this.album = { pos: album, node };
	}

	get positions() {
		const all = itemPositions(this.album);
		return this.indices.map((index) => all[index]);
	}

	get items() {
		return this.indices.map((index) => this.album.node.child(index));
	}

	private at(index: number) {
		return itemPositions(this.album)[index];
	}

	map(doc: PmNode, mapping: Mappable): Selection {
		const mapped = (pos: number) => {
			const result = mapping.mapResult(pos, 1);
			return result.deletedAfter ? null : result.pos;
		};
		const kept = this.positions.flatMap((pos) => {
			const at = mapped(pos);
			return at === null ? [] : [at];
		});
		return (
			selectItemsAt(
				doc,
				kept,
				mapped(this.at(this.anchorIndex)),
				mapped(this.at(this.headIndex)),
			) ?? near(doc, mapping.map(this.from, -1))
		);
	}

	content() {
		return new Slice(Fragment.from(this.items), 0, 0);
	}

	replace(tr: Transaction, content = Slice.empty) {
		if (content.size) return super.replace(tr, content);
		removeItems(tr, this.album, this.indices);
	}

	eq(other: Selection): boolean {
		return (
			other instanceof ItemSelection &&
			other.album.pos === this.album.pos &&
			other.anchorIndex === this.anchorIndex &&
			other.headIndex === this.headIndex &&
			other.indices.join() === this.indices.join()
		);
	}

	toJSON() {
		return {
			type: "items",
			items: this.positions,
			anchor: this.at(this.anchorIndex),
			head: this.at(this.headIndex),
		};
	}

	static fromJSON(
		doc: PmNode,
		json: { items: number[]; anchor: number; head: number },
	) {
		return (
			selectItemsAt(doc, json.items, json.anchor, json.head) ??
			near(doc, json.items[0] ?? 0)
		);
	}

	getBookmark(): SelectionBookmark {
		return new ItemBookmark(
			this.positions,
			this.at(this.anchorIndex),
			this.at(this.headIndex),
		);
	}
}

ItemSelection.prototype.visible = false;

Selection.jsonID("items", ItemSelection);

class ItemBookmark implements SelectionBookmark {
	constructor(
		readonly items: number[],
		readonly anchor: number,
		readonly head: number,
	) {}

	map(mapping: Mappable): SelectionBookmark {
		const each = (pos: number) => mapping.map(pos, 1);
		return new ItemBookmark(
			this.items.map(each),
			each(this.anchor),
			each(this.head),
		);
	}

	resolve(doc: PmNode): Selection {
		return (
			selectItemsAt(doc, this.items, this.anchor, this.head) ??
			near(doc, this.items[0] ?? 0)
		);
	}
}

export const selectItems = (
	doc: PmNode,
	album: number,
	indices: number[],
	anchor: number | null = null,
	head: number | null = null,
): Selection | null => {
	const node = doc.nodeAt(album);
	if (!isAlbum(node)) return null;
	const chosen = [...new Set(indices)]
		.filter((index) => index >= 0 && index < node.childCount)
		.sort((a, b) => a - b);
	if (!chosen.length) return null;
	if (chosen.length === 1)
		return NodeSelection.create(
			doc,
			itemPositions({ pos: album, node })[chosen[0]],
		);
	const pick = (index: number | null, fallback: number) =>
		index !== null && chosen.includes(index) ? index : fallback;
	return new ItemSelection(
		doc,
		album,
		chosen,
		pick(anchor, chosen[0]),
		pick(head, chosen[chosen.length - 1]),
	);
};

export const selectItemsAt = (
	doc: PmNode,
	positions: number[],
	anchor: number | null = null,
	head: number | null = null,
): Selection | null => {
	const album = positions.length ? albumOfItem(doc, positions[0]) : null;
	if (!album) return null;
	const all = itemPositions(album);
	const indexOf = (pos: number | null) =>
		pos === null ? null : all.indexOf(pos);
	const indices = positions
		.filter((pos) => albumOfItem(doc, pos)?.pos === album.pos)
		.map((pos) => all.indexOf(pos));
	return selectItems(doc, album.pos, indices, indexOf(anchor), indexOf(head));
};

export const isItemSelection = (
	selection: Selection,
): selection is ItemSelection => selection instanceof ItemSelection;
