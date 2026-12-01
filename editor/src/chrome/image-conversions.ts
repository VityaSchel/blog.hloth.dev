import { NodeSelection, type Command } from "prosemirror-state";
import { closeHistory } from "prosemirror-history";
import type { Fragment, Node as PmNode } from "prosemirror-model";
import type { LucideIcon } from "@lucide/svelte";
import GalleryHorizontal from "@lucide/svelte/icons/gallery-horizontal";
import ImageIcon from "@lucide/svelte/icons/image";
import Images from "@lucide/svelte/icons/images";
import LayoutGrid from "@lucide/svelte/icons/layout-grid";
import {
	hasAttribute,
	jsxAttributes,
	withAttribute,
	type JsxAttribute,
} from "../mdx-doc/attributes";
import { schema } from "../mdx-doc/schema";

export type AlbumForm = "carousel" | "gallery";

export type ImageForm = "image" | "panorama" | AlbumForm;

export type ImageFormEntry = {
	key: ImageForm;
	label: string;
	icon: LucideIcon;
	reason: string | null;
};

type ImageHost = { pos: number; node: PmNode; form: ImageForm };

const { carousel, gallery, image, panorama } = schema.nodes;

const LABELS: Record<ImageForm, [string, LucideIcon]> = {
	image: ["Regular image", ImageIcon],
	panorama: ["Full-bleed (Panorama)", Images],
	carousel: ["Carousel", GalleryHorizontal],
	gallery: ["Gallery", LayoutGrid],
};

const FORMS: ImageForm[] = ["image", "panorama", "carousel", "gallery"];

const ALBUMS: AlbumForm[] = ["carousel", "gallery"];

const CAPTION_LOST = "A carousel has no caption, so switching drops it.";

const isAlbumForm = (form: ImageForm): form is AlbumForm =>
	form === "carousel" || form === "gallery";

const formOf = (node: PmNode): ImageForm | null => {
	if (node.type === image) return "image";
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
	const parentForm = form === "image" ? formOf($pos.parent) : null;
	if (parentForm)
		return { pos: $pos.before(), node: $pos.parent, form: parentForm };
	return { pos, node, form };
};

const soleImage = (host: PmNode): PmNode | null => {
	if (host.type === image) return host;
	const only = host.childCount === 1 ? host.firstChild : null;
	return only?.type === image ? only : null;
};

const holdsItems = (host: PmNode) =>
	host.type === carousel || host.type === gallery;

const reasonFor = (host: PmNode, form: ImageForm): string | null => {
	if (soleImage(host) || (isAlbumForm(form) && holdsItems(host))) return null;
	const target = form === "panorama" ? "A panorama" : "A regular image";
	if (host.childCount > 1)
		return `${target} holds one image; this ${formOf(host)} has ${host.childCount} items`;
	return `${target} holds an image, not a video`;
};

export const imageFormEntries = (host: ImageHost): ImageFormEntry[] =>
	FORMS.map((key) => {
		const [label, icon] = LABELS[key];
		const reason = key === host.form ? null : reasonFor(host.node, key);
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

const hasCaption = (host: PmNode) =>
	host.type === gallery && hasAttribute(jsxAttributes(host), "caption");

export const albumSwitch = (doc: PmNode, pos: number) => {
	const host = imageHostAt(doc, pos);
	if (!host || !isAlbumForm(host.form)) return null;
	const note = ALBUM_NOTES[host.form];
	return {
		form: host.form,
		entries: ALBUMS.map((key) => ({ key, label: LABELS[key][0] })),
		note: hasCaption(host.node) ? `${note} ${CAPTION_LOST}` : note,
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

const switchedAttributes = (host: PmNode, form: AlbumForm) => {
	const attributes = jsxAttributes(host);
	return form === "gallery"
		? attributes
		: withAttribute(attributes, "caption", null);
};

const converted = (host: PmNode, form: ImageForm): PmNode | null => {
	if (isAlbumForm(form) && holdsItems(host))
		return wrapperNode(form, host.content, switchedAttributes(host, form));
	const item = soleImage(host);
	if (!item) return null;
	return form === "image" ? item : wrapperNode(form, item);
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
		const imagePos = switched || next.type === image ? host.pos : host.pos + 1;
		dispatch?.(
			tr.setSelection(NodeSelection.create(tr.doc, imagePos)).scrollIntoView(),
		);
		return true;
	};
