import type { Mark, Node as PmNode } from "prosemirror-model";
import { componentSpec } from "blog.hloth.dev-shared/src/component-specs";

export const isBlockComponentMark = (mark: Mark) =>
	mark.type.name === "jsx" &&
	componentSpec(String(mark.attrs.name))?.inline === false;

export const hostsBlockComponent = (node: PmNode) => {
	let found = false;
	node.forEach((child) => {
		if (child.marks.some(isBlockComponentMark)) found = true;
	});
	return found;
};

const isJsxChild = (child: PmNode) =>
	child.marks.some((mark) => mark.type.name === "jsx") ||
	(child.isInline &&
		!child.isText &&
		child.type.name !== "hardBreak" &&
		child.type.name !== "footnoteReference" &&
		child.type.name !== "inlineImage" &&
		child.type.name !== "unknownInline");

const isBlank = (child: PmNode) => child.isText && !child.text?.trim();

export const unravels = (node: PmNode) => {
	let jsx = 0;
	let other = 0;
	node.forEach((child) => {
		if (isJsxChild(child)) jsx += 1;
		else if (!isBlank(child)) other += 1;
	});
	return jsx > 0 && other === 0;
};

export const rendersAsFragment = (node: PmNode) =>
	hostsBlockComponent(node) || unravels(node);
