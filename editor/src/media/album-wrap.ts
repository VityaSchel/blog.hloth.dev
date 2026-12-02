import {
	NodeSelection,
	type Command,
	type EditorState,
} from "prosemirror-state";
import { closeHistory } from "prosemirror-history";
import { componentNodeName } from "../mdx-doc/schema";
import { blocksIn, type BlockRange } from "../plugins/block-selection-range";
import { albumNode, isAlbum } from "./carousel";

export type AlbumKind = "carousel" | "gallery";

export const ALBUM_KINDS: { key: AlbumKind; label: string }[] = [
	{ key: "carousel", label: "Carousel" },
	{ key: "gallery", label: "Gallery" },
];

export const WRAP_REASON = "Only images and videos can share an album";

const MEDIA = new Set([componentNodeName("Image"), componentNodeName("Video")]);

const isMedia = (name: string) => MEDIA.has(name);

export const holdsMedia = (state: EditorState, range: BlockRange) =>
	blocksIn(state.doc, range).some(({ node }) => isMedia(node.type.name));

export const mediaRun = (state: EditorState, range: BlockRange) => {
	const blocks = blocksIn(state.doc, range);
	const $from = state.doc.resolve(range.from);
	if (blocks.length < 2 || isAlbum($from.parent)) return null;
	return blocks.every(({ node }) => isMedia(node.type.name)) ? blocks : null;
};

export const wrapReason = (state: EditorState, range: BlockRange) =>
	mediaRun(state, range) ? null : WRAP_REASON;

export const wrapIntoAlbum =
	(range: BlockRange, kind: AlbumKind): Command =>
	(state, dispatch) => {
		const blocks = mediaRun(state, range);
		if (!blocks) return false;
		const album = albumNode(
			componentNodeName(kind === "carousel" ? "Carousel" : "Gallery"),
			blocks.map(({ node }) => node),
		);
		const $from = state.doc.resolve(range.from);
		const index = $from.index();
		if (!$from.parent.canReplaceWith(index, index + blocks.length, album.type))
			return false;
		if (!dispatch) return true;
		const tr = closeHistory(state.tr).replaceWith(range.from, range.to, album);
		dispatch(
			tr
				.setSelection(NodeSelection.create(tr.doc, range.from))
				.scrollIntoView(),
		);
		return true;
	};
