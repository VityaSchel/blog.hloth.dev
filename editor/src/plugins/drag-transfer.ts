import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";

export const prepareTransfer = (
	view: EditorView,
	pos: number,
	node: PmNode,
	transfer: DataTransfer,
) => {
	const slice = view.state.doc.slice(pos, pos + node.nodeSize);
	const { dom, text } = view.serializeForClipboard(slice);
	transfer.clearData();
	transfer.setData("text/html", dom.innerHTML);
	transfer.setData("text/plain", text);
	transfer.effectAllowed = "move";
	const image = view.nodeDOM(pos);
	if (image instanceof HTMLElement) transfer.setDragImage(image, 0, 0);
	view.dragging = { slice, move: true };
};
