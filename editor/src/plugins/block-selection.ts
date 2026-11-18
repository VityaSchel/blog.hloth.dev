import {
	Selection,
	SelectionRange,
	TextSelection,
	type SelectionBookmark,
	type Transaction,
} from "prosemirror-state";
import {
	Slice,
	type Node as PmNode,
	type ResolvedPos,
} from "prosemirror-model";
import type { Mappable } from "prosemirror-transform";
import {
	blocksIn,
	rangeBetween,
	removalSpan,
	type BlockRange,
} from "./block-selection-range";

const fallback = (doc: PmNode, pos: number) =>
	Selection.near(doc.resolve(Math.max(0, Math.min(pos, doc.content.size))));

export class BlockSelection extends Selection {
	constructor(
		$anchor: ResolvedPos,
		$head: ResolvedPos,
		readonly returnTo: number | null = null,
	) {
		const [$from, $to] =
			$anchor.pos <= $head.pos ? [$anchor, $head] : [$head, $anchor];
		super($anchor, $head, [new SelectionRange($from, $to)]);
	}

	static create(
		doc: PmNode,
		range: BlockRange,
		headFirst = false,
		returnTo: number | null = null,
	) {
		const $from = doc.resolve(range.from);
		const $to = doc.resolve(range.to);
		return headFirst
			? new BlockSelection($to, $from, returnTo)
			: new BlockSelection($from, $to, returnTo);
	}

	static between(doc: PmNode, anchor: number, head: number): Selection {
		const range = rangeBetween(doc, anchor, head);
		return range
			? BlockSelection.create(doc, range, head < anchor)
			: fallback(doc, head);
	}

	static fromJSON(doc: PmNode, json: { anchor: number; head: number }) {
		return BlockSelection.between(doc, json.anchor, json.head);
	}

	get headFirst() {
		return this.head < this.anchor;
	}

	get range(): BlockRange {
		return { from: this.from, to: this.to };
	}

	get blocks() {
		return blocksIn(this.$from.doc, this.range);
	}

	map(doc: PmNode, mapping: Mappable): Selection {
		const from = mapping.map(this.from, 1);
		const to = mapping.map(this.to, -1);
		if (from >= to) return fallback(doc, from);
		const range = rangeBetween(doc, from, to);
		const returnTo =
			this.returnTo === null ? null : mapping.map(this.returnTo, -1);
		return range
			? BlockSelection.create(doc, range, this.headFirst, returnTo)
			: fallback(doc, from);
	}

	withReturn(returnTo: number | null) {
		return new BlockSelection(this.$anchor, this.$head, returnTo);
	}

	replace(tr: Transaction, content = Slice.empty) {
		if (content.size) return super.replace(tr, content);
		const span = removalSpan(tr.doc, this.range);
		tr.delete(span.from, span.to);
		tr.setSelection(caretAfterBlocks(tr.doc, tr.mapping.map(span.from, -1)));
	}

	eq(other: Selection): boolean {
		return (
			other instanceof BlockSelection &&
			other.anchor === this.anchor &&
			other.head === this.head
		);
	}

	toJSON() {
		return { type: "block", anchor: this.anchor, head: this.head };
	}

	getBookmark(): SelectionBookmark {
		return new BlockBookmark(this.anchor, this.head);
	}
}

BlockSelection.prototype.visible = false;

Selection.jsonID("block", BlockSelection);

class BlockBookmark implements SelectionBookmark {
	constructor(
		readonly anchor: number,
		readonly head: number,
	) {}

	map(mapping: Mappable): SelectionBookmark {
		const forward = this.anchor <= this.head;
		return new BlockBookmark(
			mapping.map(this.anchor, forward ? 1 : -1),
			mapping.map(this.head, forward ? -1 : 1),
		);
	}

	resolve(doc: PmNode): Selection {
		return BlockSelection.between(doc, this.anchor, this.head);
	}
}

export const isBlockSelection = (
	selection: Selection,
): selection is BlockSelection => selection instanceof BlockSelection;

export const selectedBlocks = (selection: Selection) =>
	isBlockSelection(selection) ? selection.blocks : [];

export const coversBlock = (selection: Selection, pos: number) =>
	isBlockSelection(selection) && pos >= selection.from && pos < selection.to;

export const caretAfterBlocks = (doc: PmNode, pos: number) =>
	TextSelection.near(doc.resolve(Math.min(pos, doc.content.size)), -1);

export const keepReturn = (
	next: Selection | null,
	previous: Selection,
	map: (pos: number) => number = (pos) => pos,
) =>
	next instanceof BlockSelection &&
	previous instanceof BlockSelection &&
	previous.returnTo !== null
		? next.withReturn(map(previous.returnTo))
		: next;
