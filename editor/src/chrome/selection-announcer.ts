import type { Node as PmNode } from "prosemirror-model";
import type { Selection } from "prosemirror-state";
import { specForNode } from "../mdx-doc/schema";
import { isBlockSelection } from "../plugins/block-selection";
import { isItemSelection } from "../media/item-selection";

export const ANNOUNCE_DELAY = 150;
export const TYPING_HINT = "Press Enter to edit, or Escape to go back to text";

const LABELS: Record<string, (node: PmNode) => string> = {
	paragraph: () => "Paragraph",
	heading: (node) => `Heading ${node.attrs.depth}`,
	list: (node) => (node.attrs.ordered ? "Numbered list" : "Bulleted list"),
	listItem: () => "List item",
	blockquote: () => "Quote",
	codeBlock: () => "Code block",
	thematicBreak: () => "Divider",
	table: () => "Table",
	jsxBlock: (node) => String(node.attrs.name ?? "Component"),
};

export const blockLabel = (node: PmNode) =>
	LABELS[node.type.name]?.(node) ??
	specForNode(node.type.name)?.name ??
	"Block";

const plural = (count: number) => (count === 1 ? "block" : "blocks");

export const selectionMessage = (selection: Selection): string | null => {
	if (isItemSelection(selection))
		return `${selection.indices.length} of ${selection.album.node.childCount} items selected`;
	if (!isBlockSelection(selection)) return null;
	const blocks = selection.blocks;
	if (blocks.length === 1) return `${blockLabel(blocks[0].node)} selected`;
	return `${blocks.length} ${plural(blocks.length)} selected`;
};

export const deletedMessage = (count: number) =>
	`Deleted ${count} ${plural(count)}`;

export type AnnounceClock = {
	set: (run: () => void, ms: number) => unknown;
	clear: (handle: unknown) => void;
};

const timers: AnnounceClock = {
	set: (run, ms) => setTimeout(run, ms),
	clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export const announcer = (
	say: (text: string) => void,
	clock: AnnounceClock = timers,
	delay = ANNOUNCE_DELAY,
) => {
	let pending: unknown = null;
	const cancel = () => {
		if (pending !== null) clock.clear(pending);
		pending = null;
	};
	return {
		push: (text: string | null) => {
			cancel();
			if (text === null) return;
			pending = clock.set(() => {
				pending = null;
				say(text);
			}, delay);
		},
		now: (text: string) => {
			cancel();
			say(text);
		},
		cancel,
	};
};
