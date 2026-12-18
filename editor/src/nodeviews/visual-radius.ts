const SELF = ":scope";

export const VISUAL_ROOTS: Record<string, string> = {
	Image: ".img-with-background, .img-container",
	Video: "video",
	Embed: "figure > :first-child:not([data-island])",
	RichLink: ".rich-link.box-shadow",
	Callout: SELF,
	Gallery: ".gallery-album",
};

const MARK = "data-postkit-visual";

export const visualRoot = (dom: HTMLElement) => {
	const selector = VISUAL_ROOTS[dom.dataset.component ?? ""];
	if (!selector) return null;
	if (selector === SELF) return dom;
	return dom.querySelector<HTMLElement>(selector);
};

export const readRadius = (root: Element) => {
	const value = Number.parseFloat(getComputedStyle(root).borderTopLeftRadius);
	return Number.isFinite(value) ? value : 0;
};

const clearMarks = (dom: HTMLElement) => {
	for (const old of dom.querySelectorAll(`[${MARK}]`))
		if (old.closest(".postkit-component") === dom) old.removeAttribute(MARK);
};

export const applyVisualRadius = (dom: HTMLElement) => {
	clearMarks(dom);
	const root = visualRoot(dom);
	if (!root) {
		dom.style.removeProperty("--postkit-r");
		return null;
	}
	if (root !== dom) root.setAttribute(MARK, "");
	const radius = readRadius(root);
	dom.style.setProperty("--postkit-r", `${radius}px`);
	return radius;
};
