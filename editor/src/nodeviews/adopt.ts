import type { JsxAttribute } from "../mdx-doc/attributes";

export const SLOT_MARKER = '<span data-pm-slot="true"></span>';

const OWN_CLASSES = [
	"postkit-component",
	"postkit-inline",
	"postkit-strip",
	"is-selected",
];
const OWN_ATTRIBUTES = [
	"data-component",
	"contenteditable",
	"data-postkit-slot",
	"data-postkit-one-line",
	"data-postkit-fragment",
];

export const isHtmlElement = (name: string) => /^[a-z]/.test(name);

export const setStringAttributes = (
	element: Element,
	attributes: readonly JsxAttribute[],
) => {
	for (const attribute of attributes)
		if (attribute.kind === "string")
			element.setAttribute(attribute.name, attribute.value);
};

const isBlank = (node: ChildNode) =>
	node.nodeType === Node.TEXT_NODE && !node.textContent?.trim();

const meaningful = (node: ParentNode) =>
	Array.from(node.childNodes).filter((child) => !isBlank(child));

const resetAttributes = (element: Element, from: Element | null) => {
	const own = OWN_CLASSES.filter((name) => element.classList.contains(name));
	for (const { name } of Array.from(element.attributes))
		if (!OWN_ATTRIBUTES.includes(name)) element.removeAttribute(name);
	if (from)
		for (const { name, value } of Array.from(from.attributes))
			element.setAttribute(
				name,
				name === "class"
					? value.replace(/\b(select-none|pointer-events-none)\b/g, "").trim()
					: value,
			);
	if (own.length) element.classList.add(...own);
};

export const lockChrome = (root: Element, slot: Element | undefined) => {
	for (const child of Array.from(root.children)) {
		if (child === slot) continue;
		if (slot && child.contains(slot)) lockChrome(child, slot);
		else if (child.getAttribute("contenteditable") !== "false")
			child.setAttribute("contenteditable", "false");
	}
};

export const adoptChrome = (
	dom: HTMLElement,
	html: string,
	slot?: HTMLElement,
) => {
	const template = document.createElement("template");
	template.innerHTML = html;
	const staged = template.content;
	let top = meaningful(staged);
	while (
		top.length === 1 &&
		top[0] instanceof Element &&
		top[0].matches("[data-island], astro-slot")
	)
		top = meaningful(top[0]);
	const only = top.length === 1 && top[0] instanceof Element ? top[0] : null;
	const root = only?.tagName === dom.tagName ? only : null;
	resetAttributes(dom, root);
	dom.toggleAttribute("data-postkit-fragment", !root && slot !== dom);
	if (slot === dom) return;
	const sentinel = staged.querySelector("[data-pm-slot]");
	const host = sentinel?.parentElement ?? null;
	const mergeHost =
		slot !== undefined &&
		host !== null &&
		host !== root &&
		meaningful(host).length === 1;
	if (slot) resetAttributes(slot, mergeHost ? host : null);
	dom.replaceChildren(...(root ? Array.from(root.childNodes) : top));
	if (slot && sentinel) (mergeHost ? host : sentinel).replaceWith(slot);
	else if (slot) dom.append(slot);
	lockChrome(dom, slot);
};
