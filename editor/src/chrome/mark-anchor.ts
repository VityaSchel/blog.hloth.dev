import type { EditorView } from "prosemirror-view";
import { closeHistory } from "prosemirror-history";
import { NodeSelection } from "prosemirror-state";
import type { Mark } from "prosemirror-model";
import type { ComponentSpec } from "blog.hloth.dev-shared/src/component-specs";
import {
	componentNodeName,
	isInlineImage,
	specForNode,
} from "../mdx-doc/schema";
import type { JsxAttribute } from "../mdx-doc/attributes";
import {
	inlineImageAttrs,
	settingsAttributes,
} from "../mdx-doc/inline-image-attributes";
import {
	isComponentMark,
	wholeComponentRange,
} from "../plugins/component-marks";
import { frameBox, relativeRect, type Rect } from "./geometry";

export type MarkRun = { from: number; to: number; mark: Mark };

type Target = { pos: number; run?: MarkRun };

const markElement = (view: EditorView, from: number) => {
	const { node } = view.domAtPos(from + 1);
	const element = node instanceof Element ? node : node.parentElement;
	return element?.closest<HTMLElement>(".postkit-component-inline") ?? null;
};

export const selectedMarkRun = (
	view: EditorView,
): { run: MarkRun; spec: ComponentSpec; rect: Rect } | null => {
	const range = wholeComponentRange(view.state);
	const mark = range
		? view.state.doc.nodeAt(range.from)?.marks.find(isComponentMark)
		: undefined;
	const spec = mark && specForNode(componentNodeName(String(mark.attrs.name)));
	const element = range && markElement(view, range.from);
	if (!range || !mark || !spec || !element) return null;
	const rect = relativeRect(element.getBoundingClientRect(), frameBox(view));
	return { run: { ...range, mark }, spec, rect };
};

const currentMark = (view: EditorView, run: MarkRun) =>
	view.state.doc
		.nodeAt(run.from)
		?.marks.find(
			(mark) =>
				isComponentMark(mark) && mark.attrs.name === run.mark.attrs.name,
		);

export const targetAttributes = (
	view: EditorView,
	target: Target,
): JsxAttribute[] => {
	const owner = target.run
		? currentMark(view, target.run)
		: view.state.doc.nodeAt(target.pos);
	return owner ? settingsAttributes(owner) : [];
};

export const targetElement = (view: EditorView, target: Target) => {
	if (target.run) return markElement(view, target.run.from);
	const dom = view.nodeDOM(target.pos);
	return dom instanceof HTMLElement ? dom : null;
};

export const commitAttributes = (
	view: EditorView,
	target: Target,
	attributes: JsxAttribute[],
) => {
	const tr = closeHistory(view.state.tr);
	if (target.run) {
		const mark = currentMark(view, target.run);
		if (!mark) return;
		const { from, to } = target.run;
		tr.removeMark(from, to, mark);
		tr.addMark(from, to, mark.type.create({ ...mark.attrs, attributes }));
		return view.dispatch(tr);
	}
	const node = view.state.doc.nodeAt(target.pos);
	if (!node) return;
	tr.setNodeMarkup(
		target.pos,
		undefined,
		isInlineImage(node)
			? inlineImageAttrs(node, attributes)
			: { ...node.attrs, attributes },
	);
	const { selection } = view.state;
	if (selection instanceof NodeSelection && selection.from === target.pos)
		tr.setSelection(NodeSelection.create(tr.doc, target.pos));
	view.dispatch(tr);
};
