import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import GithubSlugger from "github-slugger";
import { schema } from "../mdx-doc/schema";
import { fitsOneLine } from "../mdx-doc/line";
import { footnoteOrdinal } from "../footnotes";

export type Section = {
	slug: string;
	text: string;
	depth: number;
	pos: number;
	end: number;
	line: boolean;
	parent: string | null;
};

const HEADING_CLASS = "group/heading";

const lineDepthOf = (node: PmNode) => {
	const depth = node.attrs.oneLine;
	return typeof depth === "number" && depth > 0 && fitsOneLine(node)
		? depth
		: 0;
};

const inlineText = (doc: PmNode, node: PmNode): string => {
	if (node.isText) return node.text ?? "";
	if (node.type === schema.nodes.footnoteReference)
		return String(
			footnoteOrdinal(doc, String(node.attrs.identifier)) ||
				node.attrs.label ||
				"",
		);
	if (node.isLeaf) return "";
	let text = "";
	node.forEach((child) => {
		text += inlineText(doc, child);
	});
	return text;
};

export const documentSections = (doc: PmNode): Section[] => {
	const slugger = new GithubSlugger();
	const sections: Section[] = [];
	doc.descendants((node, pos) => {
		const heading = node.type === schema.nodes.heading;
		const depth = heading ? Number(node.attrs.depth) : lineDepthOf(node);
		if (!depth) return node.type !== schema.nodes.footnotes;
		const text = node.textContent;
		const parent = sections.findLast((section) => section.depth < depth);
		sections.push({
			slug: slugger.slug(inlineText(doc, node)),
			text: text.trim(),
			depth,
			pos,
			end: pos + node.nodeSize,
			line: !heading,
			parent: parent?.text || null,
		});
		return false;
	});
	return sections;
};

export const sectionLabel = (section: Section, sections: Section[]) => ({
	text: section.text || section.slug,
	context: sections.some(
		(other) => other !== section && other.text === section.text,
	)
		? section.parent
		: null,
});

const decoded = (fragment: string) => {
	try {
		return decodeURIComponent(fragment);
	} catch {
		return fragment;
	}
};

export const sectionSlug = (url: string | undefined) =>
	url?.startsWith("#") ? decoded(url.slice(1)) : null;

export const sectionForLink = (
	sections: Section[],
	url: string | undefined,
) => {
	const slug = sectionSlug(url);
	return slug === null
		? undefined
		: sections.find((section) => section.slug === slug);
};

export const matchSections = (sections: Section[], query: string) => {
	const needle = query.replace(/^#/, "").trim().toLowerCase();
	if (!needle || /^[a-z][a-z0-9+.-]*:|^\//i.test(query)) return sections;
	return sections.filter(
		(section) =>
			section.slug.includes(needle) ||
			section.text.toLowerCase().includes(needle),
	);
};

const emptyHeading = (depth: number, slug: string) => {
	const heading = document.createElement(`h${depth}`);
	heading.className = HEADING_CLASS;
	heading.id = slug;
	heading.contentEditable = "false";
	return heading;
};

const anchorGap = () => {
	const gap = document.createElement("span");
	gap.className = "postkit-heading-gap";
	gap.setAttribute("aria-hidden", "true");
	gap.contentEditable = "false";
	gap.textContent = "#";
	return gap;
};

const WIDGET = { raw: true, ignoreSelection: true };

const sectionDecorations = (section: Section) =>
	section.line
		? [
				Decoration.widget(
					section.pos,
					() => emptyHeading(section.depth, section.slug),
					{
						...WIDGET,
						side: -1,
						key: `line-heading-${section.depth}-${section.slug}`,
					},
				),
				Decoration.widget(section.end, anchorGap, {
					...WIDGET,
					side: 1,
					key: `line-gap-${section.depth}-${section.slug}`,
				}),
			]
		: [
				Decoration.node(section.pos, section.end, {
					id: section.slug,
					class: HEADING_CLASS,
				}),
			];

const headingDecorations = (doc: PmNode) =>
	DecorationSet.create(doc, documentSections(doc).flatMap(sectionDecorations));

const headingKey = new PluginKey<DecorationSet>("postkit-heading-ids");

export const headingIds = () =>
	new Plugin<DecorationSet>({
		key: headingKey,
		state: {
			init: (_config, state) => headingDecorations(state.doc),
			apply: (tr, previous) =>
				tr.docChanged ? headingDecorations(tr.doc) : previous,
		},
		props: { decorations: (state) => headingKey.getState(state) },
	});
