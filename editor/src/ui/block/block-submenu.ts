import type { EditorView } from "prosemirror-view";
import { styleKeyAt } from "../../chrome/convert";
import { isWrapper } from "../../chrome/block-scope";
import { wrapperKey } from "../../chrome/wrapper-commands";
import { blockTurnInto, wrapperTurnInto } from "../../chrome/turn-into";
import {
	albumFormEntries,
	imageFormEntries,
	imageHostAt,
	type ImageForm,
} from "../../chrome/image-conversions";
import { wrapReason } from "../../media/album-wrap";
import { blocksIn } from "../../plugins/block-selection-range";
import { targetPos, type Target } from "../../chrome/surfaces";
import { isAlbum } from "../../media/carousel";

export type SubmenuProps = {
	view: EditorView;
	version: number;
	target: Target;
	onstyle: (key: string) => void;
	onform: (form: ImageForm) => void;
	onsplit: () => void;
};

const LIST_CODE =
	"A list item can't become a code block; turn the list into paragraphs first";

const inListItem = (doc: EditorView["state"]["doc"], pos: number) => {
	if (doc.nodeAt(pos)?.type.name === "listItem") return true;
	const $pos = doc.resolve(pos);
	for (let depth = $pos.depth; depth > 0; depth--)
		if ($pos.node(depth).type.name === "listItem") return true;
	return false;
};

const withListReason = (inList: boolean) =>
	inList
		? blockTurnInto.map((entry) =>
				entry.key === "codeBlock" ? { ...entry, reason: LIST_CODE } : entry,
			)
		: blockTurnInto;

const commonKey = (keys: string[]) =>
	keys.every((key) => key === keys[0]) ? (keys[0] ?? null) : null;

export const styleChoices = (view: EditorView, target: Target) => {
	const { doc } = view.state;
	if (target.kind === "range") {
		const blocks = blocksIn(doc, target);
		const keys = blocks.map(({ pos }) => styleKeyAt(doc, pos));
		const inList = blocks.some(({ pos }) => inListItem(doc, pos));
		return { entries: withListReason(inList), value: commonKey(keys) };
	}
	const pos = targetPos(target);
	const node = doc.nodeAt(pos);
	if (node && isWrapper(node))
		return { entries: wrapperTurnInto(node), value: wrapperKey(node) };
	return {
		entries: withListReason(inListItem(doc, pos)),
		value: styleKeyAt(doc, pos),
	};
};

export const formChoices = (view: EditorView, target: Target) => {
	if (target.kind === "range")
		return {
			entries: albumFormEntries(wrapReason(view.state, target)),
			value: null,
			split: 0,
		};
	const host = imageHostAt(view.state.doc, targetPos(target));
	if (!host) return null;
	return {
		entries: imageFormEntries(host),
		value: host.form,
		split: isAlbum(host.node) ? host.node.childCount : 0,
	};
};

export const choiceLabel = (
	entries: { key: string; label: string }[],
	value: string | null,
) =>
	value === null
		? "Mixed"
		: (entries.find((entry) => entry.key === value)?.label ?? "");
