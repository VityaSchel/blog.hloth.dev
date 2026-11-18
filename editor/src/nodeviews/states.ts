import type { Node as PmNode } from "prosemirror-model";
import type { PropSpec } from "blog.hloth.dev-shared/src/component-specs";
import { specForNode } from "../mdx-doc/schema";
import {
	attributeValue,
	hasAttribute,
	jsxAttributes,
} from "../mdx-doc/attributes";

export const CONTENT_FIELD = "content";

const NEEDS_CONTENT = new Set(["Attachments"]);

const missingProp = (node: PmNode): PropSpec | undefined => {
	const attributes = jsxAttributes(node);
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

export type BlankKind =
	| "image"
	| "video"
	| "carousel"
	| "panorama"
	| "embed"
	| "richlink"
	| "attachments"
	| "settings";

export type BlankRun = "pick" | "url" | "content" | "settings";

export type BlankCopy = {
	kind: BlankKind;
	title: string;
	description: string;
	action: string;
	hint: string;
	run: BlankRun;
	prop?: string;
	accept?: "image" | "video" | "media";
	multiple: boolean;
	input?: "url";
	placeholder?: string;
};

type Fixed = Omit<BlankCopy, "kind">;

const pick = (
	title: string,
	description: string,
	action: string,
	accept: BlankCopy["accept"],
	multiple: boolean,
): Fixed => ({
	title,
	description,
	action,
	hint: "Choose",
	run: "pick",
	prop: "src",
	accept,
	multiple,
});

const link = (
	title: string,
	description: string,
	action: string,
	placeholder: string,
): Fixed => ({
	title,
	description,
	action,
	hint: "Paste a link",
	run: "url",
	prop: "url",
	multiple: false,
	input: "url",
	placeholder,
});

export const BLANK_COPY: Record<Exclude<BlankKind, "settings">, Fixed> = {
	image: pick(
		"Image",
		"Drop images here, or choose files. Two or more become a carousel.",
		"Choose images…",
		"image",
		true,
	),
	video: pick(
		"Video",
		"Drop a video here, or choose a file. It's encoded to WebM and HEVC.",
		"Choose video…",
		"video",
		false,
	),
	carousel: pick(
		"Carousel",
		"Drop images or videos here, or choose several at once.",
		"Choose files…",
		"media",
		true,
	),
	panorama: pick(
		"Panorama",
		"Drop a wide image here. It spans the full window.",
		"Choose image…",
		"image",
		false,
	),
	embed: link(
		"Embed",
		"Paste a YouTube, Spotify, X or other link.",
		"Embed",
		"https://youtube.com/watch?v=…",
	),
	richlink: link(
		"Rich link",
		"Paste a link to show its preview card.",
		"Add link",
		"https://example.com/article",
	),
	attachments: {
		title: "Attachments",
		description: "Add links to files, repos or downloads.",
		action: "Add link",
		hint: "Add link",
		run: "content",
		multiple: false,
	},
};

export const blankCopyOf = (kind: BlankKind, label = ""): BlankCopy =>
	kind === "settings"
		? {
				kind,
				title: label,
				description: "Fill in the missing settings to render it.",
				action: "Open settings",
				hint: "Settings",
				run: "settings",
				multiple: false,
			}
		: { kind, ...BLANK_COPY[kind] };

const KINDS: Record<string, BlankKind> = {
	Carousel: "carousel",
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
