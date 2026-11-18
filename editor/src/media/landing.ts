import type { Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { isComponentBlock } from "../mdx-doc/schema";

export type Landing = { view: EditorView; element: HTMLElement; pos: number };

const landings = new Map<string, Landing>();

const changedStarts = (tr: Transaction) => {
	const starts: number[] = [];
	for (const [index, map] of tr.mapping.maps.entries()) {
		let start: number | undefined;
		map.forEach((_from, _to, newStart) => (start ??= newStart));
		if (start !== undefined)
			starts.push(tr.mapping.slice(index + 1).map(start, 1));
	}
	return starts;
};

export const changedAt = (tr: Transaction) => changedStarts(tr)[0];

export const landedAt = (tr: Transaction) => {
	const starts = changedStarts(tr);
	return (
		starts.find((at) => {
			const node = tr.doc.nodeAt(at);
			return node !== null && isComponentBlock(node);
		}) ?? starts[0]
	);
};

export const markLanding = (
	ids: string[],
	view: EditorView,
	tr: Transaction,
) => {
	const at = landedAt(tr);
	if (at === undefined || at > view.state.doc.content.size) return;
	const element = view.nodeDOM(at);
	if (!(element instanceof HTMLElement)) return;
	for (const id of ids) landings.set(id, { view, element, pos: at });
};

export const takeLanding = (id: string) => {
	const landing = landings.get(id);
	landings.delete(id);
	return landing;
};

export const landingElement = ({ view, element, pos }: Landing) => {
	if (element.isConnected) return element;
	if (pos > view.state.doc.content.size) return null;
	const current = view.nodeDOM(pos);
	return current instanceof HTMLElement ? current : null;
};
