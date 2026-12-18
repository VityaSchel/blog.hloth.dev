import { DOMSerializer, type Node as PmNode } from "prosemirror-model";
import type { RenderOutcome, RenderRequest } from "../api";
import { jsxAttributes } from "../mdx-doc/attributes";
import { isComponentNode, isInlineImage, schema } from "../mdx-doc/schema";
import { isHtmlElement, setStringAttributes } from "./adopt";
import { inlineImageItem, missingImage, renderedImage } from "./inline-image";

export type CaptionAtoms = ReadonlyMap<string, RenderOutcome>;

const isInlineComponent = (node: PmNode) =>
	node.isInline &&
	(node.type.name === "jsxInline" || isComponentNode(node.type.name));

const componentItem = (node: PmNode): RenderRequest => ({
	name: String(node.attrs.name),
	attributes: jsxAttributes(node),
});

const atomRequest = (node: PmNode): RenderRequest | null => {
	if (isInlineImage(node)) return inlineImageItem(node);
	if (!isInlineComponent(node) || isHtmlElement(String(node.attrs.name)))
		return null;
	return componentItem(node);
};

export const atomKey = (request: RenderRequest) =>
	JSON.stringify([request.name, request.attributes]);

export const captionAtoms = (items: readonly PmNode[]) => {
	const found = new Map<string, RenderRequest>();
	for (const item of items)
		item.firstChild?.descendants((node) => {
			const request = atomRequest(node);
			if (request) found.set(atomKey(request), request);
		});
	return [...found.values()];
};

const wrapped = (...nodes: (Node | string)[]) => {
	const span = document.createElement("span");
	span.append(...nodes);
	return span;
};

const elementOf = (html: string) => {
	const template = document.createElement("template");
	template.innerHTML = html;
	const { content } = template;
	const only = content.childNodes.length === 1 && content.firstElementChild;
	return only || wrapped(content);
};

const shownImage = (node: PmNode, atoms: CaptionAtoms) => {
	const outcome = atoms.get(atomKey(inlineImageItem(node)));
	const image = outcome?.status === "ok" ? renderedImage(outcome.html) : null;
	return image ?? missingImage(node);
};

const shownComponent = (node: PmNode, atoms: CaptionAtoms) => {
	const { name, attributes } = componentItem(node);
	if (isHtmlElement(name)) {
		const element = document.createElement(name);
		setStringAttributes(element, attributes);
		return element;
	}
	const outcome = atoms.get(atomKey({ name, attributes }));
	return outcome?.status === "ok"
		? elementOf(outcome.html)
		: wrapped(`<${name}/>`);
};

const shownAtom = (node: PmNode, atoms: CaptionAtoms) => {
	if (isInlineImage(node)) return shownImage(node, atoms);
	if (isInlineComponent(node)) return shownComponent(node, atoms);
	return null;
};

const serializerFor = (atoms: CaptionAtoms) => {
	const base = DOMSerializer.fromSchema(schema);
	const nodes = Object.fromEntries(
		Object.entries(base.nodes).map(([name, render]) => [
			name,
			(node: PmNode) => shownAtom(node, atoms) ?? render(node),
		]),
	);
	return new DOMSerializer(nodes, base.marks);
};

export const captionHtml = (item: PmNode, atoms: CaptionAtoms = new Map()) => {
	const caption = item.firstChild;
	if (!caption) return undefined;
	const paragraph = document.createElement("p");
	paragraph.append(serializerFor(atoms).serializeFragment(caption.content));
	return paragraph.outerHTML;
};
