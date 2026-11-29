import type { RenderOutcome } from "../api";

export const PREVIEW_HINT = "data-postkit-preview-hint";
export const PREFETCH_COMMAND = "bun run prefetch-previews";

const span = (document: Document, className: string, text = "") => {
	const element = document.createElement("span");
	element.className = className;
	element.textContent = text;
	return element;
};

const hintElement = (document: Document) => {
	const hint = document.createElement("div");
	hint.setAttribute(PREVIEW_HINT, "");
	hint.contentEditable = "false";
	hint.className =
		"mt-1.5 flex items-center gap-1.5 font-text text-chrome-xs text-muted-foreground select-none";
	const dot = span(
		document,
		"size-1.5 shrink-0 rounded-full bg-postkit-warning",
	);
	dot.setAttribute("aria-hidden", "true");
	const text = span(document, "min-w-0", "No preview saved yet. Run ");
	text.append(
		span(document, "font-mono", PREFETCH_COMMAND),
		" before publishing.",
	);
	hint.append(dot, text);
	return hint;
};

export const previewMissing = (outcome: RenderOutcome | null) =>
	outcome?.status === "ok" && outcome.preview === "missing";

export const markPreview = (
	dom: HTMLElement,
	outcome: RenderOutcome | null,
) => {
	dom.querySelector(`:scope > [${PREVIEW_HINT}]`)?.remove();
	if (previewMissing(outcome)) dom.append(hintElement(dom.ownerDocument));
};
