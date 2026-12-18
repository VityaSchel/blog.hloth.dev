import type { Node as PmNode } from "prosemirror-model";
import type { ComponentSpec } from "blog.hloth.dev-shared/src/component-specs";
import type { JsxAttribute } from "../../mdx-doc/attributes";
import { namedAttribute } from "./inspector-values";

export type InspectorTitle = { label: string; instance: string | null };

const MEDIA = new Set(["Image", "Video", "Panorama", "InlineImage"]);
const LINKS = new Set(["Embed", "RichLink"]);
const ALBUMS = new Set(["Carousel", "Gallery"]);

export const countLabel = (count: number) =>
	`${count} ${count === 1 ? "item" : "items"}`;

const hostOf = (url: string) => {
	try {
		return new URL(url).host.replace(/^www\./, "") || null;
	} catch {
		return null;
	}
};

const attachmentCount = (node: PmNode) => {
	let count = 0;
	node.descendants((child) => {
		if (child.type.name === "listItem") count += 1;
		return child.type.name !== "listItem";
	});
	return count;
};

export const inspectorTitle = (
	spec: Pick<ComponentSpec, "name" | "label">,
	node: PmNode,
	attributes: JsxAttribute[],
	file: string | null = null,
): InspectorTitle => {
	const { label } = spec;
	if (node.type.name === "footnoteReference")
		return {
			label: "Footnote",
			instance: `[^${String(node.attrs.identifier ?? "")}]`,
		};
	if (ALBUMS.has(spec.name))
		return { label, instance: countLabel(node.childCount) };
	if (spec.name === "Attachments") {
		const count = attachmentCount(node);
		return { label, instance: count ? countLabel(count) : null };
	}
	if (LINKS.has(spec.name)) {
		const url = namedAttribute(attributes, "url");
		return {
			label,
			instance: url && "value" in url ? hostOf(url.value) : null,
		};
	}
	if (MEDIA.has(spec.name)) return { label, instance: file };
	return { label, instance: null };
};

export const titleText = ({ label, instance }: InspectorTitle) =>
	instance ? `${label} · ${instance}` : label;
