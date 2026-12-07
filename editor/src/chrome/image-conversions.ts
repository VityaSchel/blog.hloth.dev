import { NodeSelection, type Command } from "prosemirror-state";
import { closeHistory } from "prosemirror-history";
import type { Fragment, Node as PmNode } from "prosemirror-model";
import type { LucideIcon } from "@lucide/svelte";
import GalleryHorizontal from "@lucide/svelte/icons/gallery-horizontal";
import ImageIcon from "@lucide/svelte/icons/image";
import Images from "@lucide/svelte/icons/images";
import LayoutGrid from "@lucide/svelte/icons/layout-grid";
import VideoIcon from "@lucide/svelte/icons/video";
import { jsxAttributes, type JsxAttribute } from "../mdx-doc/attributes";
import { schema } from "../mdx-doc/schema";
import { withoutSide } from "./image-side";
import { layoutLoss, withoutLayout } from "./gallery-layout";

export type AlbumForm = "carousel" | "gallery";

export type ItemForm = "image" | "video";

export type ImageForm = ItemForm | "panorama" | AlbumForm;

export type ImageFormEntry = {
	key: ImageForm;
	label: string;
	icon: LucideIcon;
	reason: string | null;
};

type ImageHost = { pos: number; node: PmNode; form: ImageForm };

const { carousel, gallery, image, panorama, video } = schema.nodes;

const LABELS: Record<ImageForm, [string, LucideIcon]> = {
	image: ["Regular image", ImageIcon],
	video: ["Regular video", VideoIcon],
	panorama: ["Full-bleed (Panorama)", Images],
	carousel: ["Carousel", GalleryHorizontal],
	gallery: ["Gallery", LayoutGrid],
};

const FORMS: Record<ItemForm, ImageForm[]> = {
	image: ["image", "panorama", "carousel", "gallery"],
	video: ["video", "carousel", "gallery"],
};

const TARGETS: Record<Exclude<ImageForm, AlbumForm>, string> = {
	image: "A regular image",
	video: "A regular video",
	panorama: "A panorama",
};

const ALBUMS: AlbumForm[] = ["carousel", "gallery"];

const isAlbumForm = (form: ImageForm): form is AlbumForm =>
	form === "carousel" || form === "gallery";

const isItemForm = (form: ImageForm): form is ItemForm =>
	form === "image" || form === "video";

const formOf = (node: PmNode): ImageForm | null => {
	if (node.type === image) return "image";
	if (node.type === video) return "video";
	if (node.type === panorama) return "panorama";
	if (node.type === carousel) return "carousel";
	if (node.type === gallery) return "gallery";
	return null;
};

export const imageHostAt = (doc: PmNode, pos: number): ImageHost | null => {
	const node = doc.nodeAt(pos);
	const form = node && formOf(node);
	if (!node || !form) return null;
	const $pos = doc.resolve(pos);
	const parentForm = isItemForm(form) ? formOf($pos.parent) : null;
	if (parentForm)
		return { pos: $pos.before(), node: $pos.parent, form: parentForm };
	return { pos, node, form };
};

const isItem = (node: PmNode | null) =>
	node?.type === image || node?.type === video;

const soleItem = (host: PmNode): PmNode | null => {
	if (isItem(host)) return host;
	const only = host.childCount === 1 ? host.firstChild : null;
	return isItem(only) ? only : null;
};

const itemKind = (host: PmNode): ItemForm => {
	const items = isItem(host) ? [host] : host.children;
	return items.every((item) => item.type === video) ? "video" : "image";
};

const loneType = (form: Exclude<ImageForm, AlbumForm>) =>
	form === "video" ? video : image;

const holdsItems = (host: PmNode) =>
	host.type === carousel || host.type === gallery;

const reasonFor = (host: PmNode, form: ImageForm): string | null => {
	if (isAlbumForm(form) || soleItem(host)?.type === loneType(form)) return null;
	const noun = form === "video" ? "video" : "image";
	if (host.childCount > 1)
		return `${TARGETS[form]} holds one ${noun}; this ${formOf(host)} has ${host.childCount} items`;
	const other = noun === "video" ? "an image" : "a video";
	return `${TARGETS[form]} holds ${noun === "video" ? "a" : "an"} ${noun}, not ${other}`;
};

export const imageFormEntries = (host: ImageHost): ImageFormEntry[] =>
	FORMS[itemKind(host.node)].map((key) => {
		const [label, icon] = LABELS[key];
		const reason = key === host.form ? null : reasonFor(host.node, key);
		return { key, label, icon, reason };
	});

export const albumFormEntries = (reason: string | null): ImageFormEntry[] =>
	ALBUMS.map((key) => {
		const [label, icon] = LABELS[key];
		return { key, label, icon, reason };
	});

const WRAPPERS = {
	panorama: { type: panorama, name: "Panorama" },
	carousel: { type: carousel, name: "Carousel" },
	gallery: { type: gallery, name: "Gallery" },
};

const ALBUM_NOTES: Record<AlbumForm, string> = {
	carousel: "A strip that scrolls sideways.",
	gallery: "Every item at once, in a grid.",
};

export const albumSwitch = (doc: PmNode, pos: number) => {
	const host = imageHostAt(doc, pos);
	if (!host || !isAlbumForm(host.form)) return null;
	return {
		form: host.form,
		entries: ALBUMS.map((key) => ({ key, label: LABELS[key][0] })),
		note: [ALBUM_NOTES[host.form], layoutLoss(host.node)]
			.filter(Boolean)
			.join(" "),
	};
};

const wrapperNode = (
	form: keyof typeof WRAPPERS,
	content: PmNode | Fragment,
	attributes: JsxAttribute[] = [],
) => {
	const { type, name } = WRAPPERS[form];
	return type.create({ name, attributes }, content);
};

const albumAttributes = (host: PmNode, form: AlbumForm) =>
	form === "carousel"
		? withoutLayout(jsxAttributes(host))
		: jsxAttributes(host);

const converted = (host: PmNode, form: ImageForm): PmNode | null => {
	if (isAlbumForm(form) && holdsItems(host))
		return wrapperNode(form, host.content, albumAttributes(host, form));
	const item = soleItem(host);
	if (!item || (!isAlbumForm(form) && item.type !== loneType(form)))
		return null;
	return isItemForm(form) ? item : wrapperNode(form, withoutSide(item));
};

export const convertImageForm =
	(pos: number, form: ImageForm): Command =>
	(state, dispatch) => {
		const host = imageHostAt(state.doc, pos);
		if (!host || host.form === form) return false;
		const next = converted(host.node, form);
		const $pos = state.doc.resolve(host.pos);
		const index = $pos.index();
		if (!next || !$pos.parent.canReplaceWith(index, index + 1, next.type))
			return false;
		const switched = holdsItems(host.node) && holdsItems(next);
		const end = host.pos + host.node.nodeSize;
		const tr = closeHistory(state.tr);
		if (switched) tr.setNodeMarkup(host.pos, next.type, next.attrs);
		else tr.replaceWith(host.pos, end, next);
		const itemPos = switched || isItem(next) ? host.pos : host.pos + 1;
		dispatch?.(
			tr.setSelection(NodeSelection.create(tr.doc, itemPos)).scrollIntoView(),
		);
		return true;
	};
