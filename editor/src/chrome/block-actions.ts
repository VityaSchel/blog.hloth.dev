import type { EditorState } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { hasSettings, schema, specForNode } from "../mdx-doc/schema";
import { definitionAround } from "../footnotes";
import { blocksIn } from "../plugins/block-selection-range";
import { isOpaqueBlock } from "./source";
import { isWrapper } from "./block-scope";
import { imageHostAt } from "./image-conversions";
import { isAlbum } from "../media/carousel";
import { holdsMedia } from "../media/album-wrap";
import { captionable } from "./caption-target";
import { hasHeader } from "../mdx-doc/table";
import type { Target } from "./surfaces";

export type ActionId =
	| "block.insertBelow"
	| "block.insertAbove"
	| "block.turnInto"
	| "block.form"
	| "block.settings"
	| "block.source"
	| "block.addMedia"
	| "block.addCaption"
	| "block.headerRow"
	| "block.duplicate"
	| "block.moveUp"
	| "block.moveDown"
	| "block.delete"
	| "block.goToReference";

export type BlockAction = {
	id: ActionId;
	label: string;
	keyed: boolean;
	enabled: boolean;
	reason: string | null;
	destructive: boolean;
	submenu?: "style" | "form";
	checked?: boolean;
};

export type ActionGroup = BlockAction[];

export type BlockMenuModel = {
	label: string | null;
	groups: ActionGroup[];
};

export const KEYED: ActionId[] = [
	"block.insertBelow",
	"block.insertAbove",
	"block.duplicate",
	"block.moveUp",
	"block.moveDown",
	"block.delete",
];

const LABELS: Record<ActionId, string> = {
	"block.insertBelow": "Insert below",
	"block.insertAbove": "Insert above",
	"block.turnInto": "Turn into",
	"block.form": "Turn into",
	"block.settings": "Settings",
	"block.source": "Edit source",
	"block.addMedia": "Add images or videos…",
	"block.addCaption": "Add caption",
	"block.headerRow": "Header row",
	"block.duplicate": "Duplicate",
	"block.moveUp": "Move up",
	"block.moveDown": "Move down",
	"block.delete": "Delete",
	"block.goToReference": "Go to reference",
};

export const MIXED = "Mixed blocks can't share a style";
export const FIRST = "Already first";
export const LAST = "Already last";

const action = (
	id: ActionId,
	reason: string | null = null,
	label = LABELS[id],
): BlockAction => ({
	id,
	label,
	keyed: KEYED.includes(id),
	enabled: reason === null,
	reason,
	destructive: id === "block.delete",
	...(id === "block.turnInto" ? { submenu: "style" as const } : {}),
	...(id === "block.form" ? { submenu: "form" as const } : {}),
});

const rangeOf = (state: EditorState, target: Target) => {
	if (target.kind === "range") return { from: target.from, to: target.to };
	const pos = target.kind === "block" ? target.pos : target.table;
	const node = state.doc.nodeAt(pos);
	return { from: pos, to: pos + (node?.nodeSize ?? 0) };
};

const isFootnotes = (node: PmNode | null | undefined) =>
	node?.type.name === "footnotes";

const moves = (state: EditorState, from: number, to: number) => {
	const $from = state.doc.resolve(from);
	const after = state.doc.resolve(to).nodeAfter;
	return [
		action("block.moveUp", $from.index() === 0 ? FIRST : null),
		action("block.moveDown", !after || isFootnotes(after) ? LAST : null),
	];
};

export const isTextStyled = (node: PmNode) =>
	!specForNode(node.type.name) &&
	!isOpaqueBlock(node) &&
	(node.isTextblock || node.type === schema.nodes.listItem);

const styleRow = (node: PmNode, doc: PmNode, pos: number) => {
	if (isTextStyled(node) || isWrapper(node)) return [action("block.turnInto")];
	return imageHostAt(doc, pos) ? [action("block.form")] : [];
};

const kindRows = (node: PmNode, doc: PmNode, pos: number) => {
	const rows: BlockAction[] = [];
	if (hasSettings(specForNode(node.type.name)))
		rows.push(action("block.settings"));
	if (isOpaqueBlock(node)) rows.push(action("block.source"));
	if (isAlbum(node)) rows.push(action("block.addMedia"));
	if (captionable(doc, pos)) rows.push(action("block.addCaption"));
	if (node.type === schema.nodes.table)
		rows.push({ ...action("block.headerRow"), checked: hasHeader(node) });
	return rows;
};

const inFootnote = (doc: PmNode, pos: number) =>
	doc.nodeAt(pos)?.type === schema.nodes.footnoteDefinition ||
	definitionAround(doc.resolve(pos)) !== null;

const rangeModel = (state: EditorState, from: number, to: number) => {
	const blocks = blocksIn(state.doc, { from, to });
	const styled = blocks.every(({ node }) => isTextStyled(node));
	const turnInto = holdsMedia(state, { from, to })
		? action("block.form")
		: action("block.turnInto", styled ? null : MIXED);
	return {
		label: `${blocks.length} blocks`,
		groups: [
			[action("block.insertBelow")],
			[turnInto],
			[action("block.duplicate"), ...moves(state, from, to)],
			[action("block.delete", null, `Delete ${blocks.length} blocks`)],
		],
	};
};

export const blockMenuModel = (
	state: EditorState,
	target: Target,
): BlockMenuModel => {
	const { from, to } = rangeOf(state, target);
	if (target.kind === "range" && blocksIn(state.doc, { from, to }).length > 1)
		return rangeModel(state, from, to);
	const node = state.doc.nodeAt(from);
	if (!node) return { label: null, groups: [] };
	if (inFootnote(state.doc, from))
		return { label: null, groups: [[action("block.goToReference")]] };
	return {
		label: null,
		groups: [
			[action("block.insertBelow")],
			[
				...styleRow(node, state.doc, from),
				...kindRows(node, state.doc, from),
				action("block.insertAbove"),
			],
			[action("block.duplicate"), ...moves(state, from, to)],
			[action("block.delete")],
		],
	};
};

export const blockActions = (state: EditorState, target: Target) =>
	blockMenuModel(state, target).groups;
