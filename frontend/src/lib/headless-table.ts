import type { Element, ElementContent } from "hast";

const isElement = (node: ElementContent, ...tags: string[]): node is Element =>
	node.type === "element" && tags.includes(node.tagName);

const childrenNamed = (parent: Element, ...tags: string[]) =>
	parent.children.filter((child) => isElement(child, ...tags));

const rowsOf = (section: Element) => childrenNamed(section, "tr");

const isBlank = (node: ElementContent | undefined) =>
	node?.type === "text" && node.value.trim() === "";

export const hasEmptyHead = (table: Element) => {
	const [head] = childrenNamed(table, "thead");
	const body = childrenNamed(table, "tbody").flatMap(rowsOf);
	if (!head || !body.length) return false;
	return rowsOf(head)
		.flatMap((row) => childrenNamed(row, "th", "td"))
		.every((cell) => cell.children.length === 0);
};

export const dropEmptyHead = (table: Element) => {
	if (!hasEmptyHead(table)) return false;
	const at = table.children.findIndex((child) => isElement(child, "thead"));
	const count = isBlank(table.children[at + 1]) ? 2 : 1;
	table.children.splice(at, count);
	return true;
};
