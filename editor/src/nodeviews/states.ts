import type { Node as PmNode } from "prosemirror-model";
import type { PropSpec } from "blog.hloth.dev-shared/src/component-specs";
import { specForNode } from "../mdx-doc/schema";
import { attributeValue, hasAttribute } from "../mdx-doc/attributes";
import { settingsAttributes } from "../mdx-doc/inline-image-attributes";
import { blankCopyOf, type BlankCopy, type BlankKind } from "./blank-copy";

export {
	BLANK_COPY,
	blankCopyOf,
	type BlankCopy,
	type BlankKind,
	type BlankRun,
} from "./blank-copy";

export const CONTENT_FIELD = "content";

const NEEDS_CONTENT = new Set(["Attachments"]);

const missingProp = (node: PmNode): PropSpec | undefined => {
	const attributes = settingsAttributes(node);
	return specForNode(node.type.name)?.props.find(
		(prop) =>
			(prop.kind === "asset" &&
				prop.name === "src" &&
				!hasAttribute(attributes, prop.name)) ||
			(prop.kind === "string" &&
				prop.required &&
				(prop.allowEmpty
					? !hasAttribute(attributes, prop.name)
					: !attributeValue(attributes, prop.name))),
	);
};

export const missingContent = (node: PmNode) =>
	NEEDS_CONTENT.has(String(node.attrs.name)) &&
	specForNode(node.type.name) !== undefined &&
	node.childCount === 0;

export const missingField = (node: PmNode): string | null =>
	missingProp(node)?.name ?? (missingContent(node) ? CONTENT_FIELD : null);

const phrase = (label: string) =>
	label.replace(/\b[A-Z][a-z]+\b/g, (word) => word.toLowerCase());

const KINDS: Record<string, BlankKind> = {
	Carousel: "carousel",
	Gallery: "gallery",
	Panorama: "panorama",
	Image: "image",
	Video: "video",
	Embed: "embed",
	RichLink: "richlink",
};

const kindOf = (
	node: PmNode,
	missing: PropSpec | undefined,
	parent: string | undefined,
): BlankKind | null => {
	const name = String(node.attrs.name);
	if (missing?.kind === "asset")
		return KINDS[parent ?? ""] ?? KINDS[name] ?? "image";
	if (missing?.name === "url") return KINDS[name] ?? "settings";
	if (missing) return "settings";
	return missingContent(node) ? "attachments" : null;
};

export const blankCopy = (node: PmNode, parent?: string): BlankCopy | null => {
	const missing = missingProp(node);
	const kind = kindOf(node, missing, parent);
	if (!kind) return null;
	const copy = blankCopyOf(kind, specForNode(node.type.name)?.label);
	if (kind !== "settings" || !missing) return copy;
	return {
		...copy,
		prop: missing.name,
		description: `Set the ${phrase(missing.label)} in settings to render it.`,
	};
};
