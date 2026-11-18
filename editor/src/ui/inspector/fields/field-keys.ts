import { singleLine, type FieldDraft } from "./field-draft.svelte";

export type EnterMode = "next" | "newline";

export type FieldKeyOptions = { enter: EnterMode; onnext?: () => void };

const CONTROL = "[data-field-control]:not(:disabled)";

export const focusNextField = (from: HTMLElement) => {
	const scope =
		from.closest("[data-field-scope], [role=dialog]") ??
		from.ownerDocument.body;
	const controls = Array.from(scope.querySelectorAll<HTMLElement>(CONTROL));
	const next = controls[controls.indexOf(from) + 1];
	if (next) next.focus();
	else from.blur();
};

const insertText = (element: HTMLElement, text: string) =>
	element.ownerDocument.execCommand("insertText", false, text);

const HISTORY_INPUTS = new Set(["historyUndo", "historyRedo"]);

export const guardFieldHistory = (element: HTMLElement) => {
	const doc = element.ownerDocument;
	const onbeforeinput = (event: InputEvent) => {
		if (!HISTORY_INPUTS.has(event.inputType)) return;
		if (doc.activeElement !== element || event.target === element) return;
		event.preventDefault();
		event.stopImmediatePropagation();
	};
	doc.addEventListener("beforeinput", onbeforeinput, true);
	return () => doc.removeEventListener("beforeinput", onbeforeinput, true);
};

export const bindFieldKeys = (
	element: HTMLInputElement | HTMLTextAreaElement,
	draft: FieldDraft,
	options: () => FieldKeyOptions,
) => {
	const next = () => {
		const { onnext } = options();
		if (onnext) onnext();
		else focusNextField(element);
	};
	const onkeydown = (event: KeyboardEvent) => {
		if (event.isComposing) return;
		if (event.key === "Escape") {
			if (draft.escape().left) element.blur();
			else {
				event.preventDefault();
				event.stopPropagation();
			}
			return;
		}
		if (event.key !== "Enter") return;
		const commits =
			options().enter === "next" || event.metaKey || event.ctrlKey;
		if (!commits) return;
		event.preventDefault();
		if (draft.escape().left) next();
	};
	const onpaste = (event: ClipboardEvent) => {
		if (options().enter !== "next") return;
		const text = event.clipboardData?.getData("text/plain") ?? "";
		if (!/[\r\n]/.test(text)) return;
		event.preventDefault();
		insertText(element, singleLine(text));
	};
	const target: HTMLElement = element;
	target.addEventListener("keydown", onkeydown);
	target.addEventListener("paste", onpaste);
	const unguard = guardFieldHistory(element);
	return () => {
		target.removeEventListener("keydown", onkeydown);
		target.removeEventListener("paste", onpaste);
		unguard();
	};
};
