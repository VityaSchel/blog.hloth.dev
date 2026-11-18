import { NodeSelection, type Command } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import type { LucideIcon } from "@lucide/svelte";
import GalleryHorizontal from "@lucide/svelte/icons/gallery-horizontal";
import ImageIcon from "@lucide/svelte/icons/image";
import Images from "@lucide/svelte/icons/images";
import { schema } from "../mdx-doc/schema";

export type ImageForm = "image" | "panorama" | "carousel";

export type ImageFormEntry = {
	key: ImageForm;
	label: string;
	icon: LucideIcon;
	reason: string | null;
};

type ImageHost = { pos: number; node: PmNode; form: ImageForm };

const { carousel, image, panorama } = schema.nodes;

const LABELS: Record<ImageForm, [string, LucideIcon]> = {
	image: ["Regular image", ImageIcon],
	panorama: ["Full-bleed (Panorama)", Images],
	carousel: ["Carousel", GalleryHorizontal],
};

const FORMS: ImageForm[] = ["image", "panorama", "carousel"];

const formOf = (node: PmNode): ImageForm | null => {
	if (node.type === image) return "image";
	if (node.type === panorama) return "panorama";
	if (node.type === carousel) return "carousel";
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

const reasonFor = (host: PmNode, form: ImageForm): string | null => {
	if (form === "carousel" || soleImage(host)) return null;
	const target = form === "panorama" ? "A panorama" : "A regular image";
	if (host.childCount > 1)
		return `${target} holds one image; this carousel has ${host.childCount} items`;
	return `${target} holds an image, not a video`;
};

export const imageFormEntries = (host: ImageHost): ImageFormEntry[] =>
	FORMS.map((key) => {
		const [label, icon] = LABELS[key];
		const reason = key === host.form ? null : reasonFor(host.node, key);
		return { key, label, icon, reason };
	});

const wrapperNode = (form: "panorama" | "carousel", item: PmNode) =>
	(form === "panorama" ? panorama : carousel).create(
		{ name: form === "panorama" ? "Panorama" : "Carousel" },
		item,
	);

const converted = (host: PmNode, form: ImageForm): PmNode | null => {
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
		const tr = state.tr.replaceWith(
			host.pos,
			host.pos + host.node.nodeSize,
			next,
		);
		const imagePos = next.type === image ? host.pos : host.pos + 1;
		dispatch?.(
			tr.setSelection(NodeSelection.create(tr.doc, imagePos)).scrollIntoView(),
		);
		return true;
	};
