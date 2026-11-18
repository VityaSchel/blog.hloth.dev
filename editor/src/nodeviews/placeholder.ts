import { NodeSelection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { schema } from "../mdx-doc/schema";
import { requestChrome } from "../plugins/chrome";
import { blankCopy, missingContent, missingField } from "./states";
import { openSettings, runBlank } from "./blank-registry";
import { platform } from "../commands/platform";
import type { Node as PmNode } from "prosemirror-model";
import { blankAround, blankBeside, plain } from "./placeholder-keys";
import { nodeTypingKeydown } from "../plugins/node-typing";

const EMPTY_SLOT = "[data-postkit-slot]:empty";

export const needsData = (node: PmNode) => blankCopy(node) !== null;

const isEnter = (event: KeyboardEvent) =>
	event.code === "Enter" ||
	event.code === "NumpadEnter" ||
	event.key === "Enter";

const isSettingsChord = (event: KeyboardEvent) =>
	isEnter(event) &&
	!event.isComposing &&
	!event.shiftKey &&
	!event.altKey &&
	(platform === "mac"
		? event.metaKey && !event.ctrlKey
		: event.ctrlKey && !event.metaKey);

const selectBlank = (view: EditorView, pos: number) =>
	view.dispatch(
		view.state.tr
			.setSelection(NodeSelection.create(view.state.doc, pos))
			.scrollIntoView(),
	);

export const placeholderKeydown = (view: EditorView, event: KeyboardEvent) => {
	const beside = blankBeside(view, event, needsData);
	if (beside !== null) {
		event.preventDefault();
		selectBlank(view, beside);
		return true;
	}
	const settings = isSettingsChord(event);
	if (!settings && !(isEnter(event) && plain(event)))
		return nodeTypingKeydown(view, event);
	const { selection } = view.state;
	const pos =
		selection instanceof NodeSelection
			? needsData(selection.node)
				? selection.from
				: null
			: blankAround(view, needsData);
	if (pos === null) return false;
	event.preventDefault();
	if (settings) return openSettings(view, pos);
	if (!(selection instanceof NodeSelection)) selectBlank(view, pos);
	return runBlank(view, pos) || requestChrome(view, "inspect");
};

const emptySlotOwner = (view: EditorView, target: EventTarget | null) => {
	if (!(target instanceof Element) || !target.matches(EMPTY_SLOT)) return null;
	const root = target.parentElement?.closest(".postkit-component");
	if (!root || !view.dom.contains(root)) return null;
	const pos = view.posAtDOM(target, 0) - 1;
	const node = pos >= 0 ? view.state.doc.nodeAt(pos) : null;
	return node && view.nodeDOM(pos) === root && missingContent(node)
		? pos
		: null;
};

export const placeholderMousedown = (view: EditorView, event: MouseEvent) => {
	const pos = emptySlotOwner(view, event.target);
	if (pos === null) return false;
	event.preventDefault();
	view.focus();
	view.dispatch(
		view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)),
	);
	return requestChrome(view, "inspect");
};

export const startContent = (view: EditorView, pos: number) => {
	const node = view.state.doc.nodeAt(pos);
	if (!node || !missingContent(node)) return false;
	const { list, listItem, paragraph } = schema.nodes;
	const item = list.createChecked(
		{ ordered: false },
		listItem.createChecked(null, paragraph.create()),
	);
	const tr = view.state.tr.insert(pos + 1, item);
	view.dispatch(
		tr.setSelection(TextSelection.create(tr.doc, pos + 4)).scrollIntoView(),
	);
	view.focus();
	return true;
};

const firstField = (root: HTMLElement) => {
	const fields = Array.from(
		root.querySelectorAll<HTMLElement>(
			".postkit-field input, .postkit-field textarea, .postkit-field button",
		),
	);
	return (
		fields.find(
			(field) =>
				field instanceof HTMLInputElement && field.required && !field.value,
		) ?? fields[0]
	);
};

const CONTROL =
	"input:not([disabled]), textarea:not([disabled]), button:not([disabled])";

const namedField = (root: HTMLElement, name: string) =>
	root.querySelector<HTMLElement>(`#postkit-field-${name}`) ??
	root
		.querySelector(`[aria-labelledby="postkit-field-${name}-label"]`)
		?.querySelector<HTMLElement>(CONTROL) ??
	null;

export const fieldToFocus = (root: HTMLElement, node: PmNode) => {
	const missing = missingField(node);
	return (missing && namedField(root, missing)) || firstField(root);
};
