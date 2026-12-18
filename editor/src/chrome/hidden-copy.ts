import type { EditorView } from "prosemirror-view";

const fixedCopy = (element: Element, deep: boolean) => {
	const copy = element.cloneNode(deep) as HTMLElement;
	copy.removeAttribute("id");
	if (getComputedStyle(element).display === "inline") return copy;
	copy.style.boxSizing = "border-box";
	copy.style.width = `${element.getBoundingClientRect().width}px`;
	return copy;
};

const ancestry = (view: EditorView, element: Element) => {
	const chain: Element[] = [];
	for (
		let at = element.parentElement;
		at && at !== view.dom;
		at = at.parentElement
	)
		chain.unshift(at);
	return chain;
};

export const inHiddenCopy = <T>(
	view: EditorView,
	element: Element,
	prepare: (copy: HTMLElement) => void,
	read: (copy: HTMLElement) => T,
): T | null => {
	const outside = view.dom.parentElement;
	if (!outside) return null;
	const root = fixedCopy(view.dom, false);
	root.removeAttribute("contenteditable");
	root.setAttribute("aria-hidden", "true");
	root.style.cssText +=
		";position:absolute;left:0;top:0;visibility:hidden;pointer-events:none";
	let parent: HTMLElement = root;
	for (const ancestor of ancestry(view, element)) {
		const copy = fixedCopy(ancestor, false);
		parent.append(copy);
		parent = copy;
	}
	const target = fixedCopy(element, true);
	prepare(target);
	parent.append(target);
	outside.append(root);
	try {
		return read(target);
	} finally {
		root.remove();
	}
};
