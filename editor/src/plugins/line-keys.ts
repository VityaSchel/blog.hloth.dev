import type { Command } from "prosemirror-state";

type Direction = "backward" | "forward";
type Alter = "move" | "extend";

const lineEdge =
	(direction: Direction, alter: Alter): Command =>
	(state, dispatch, view) => {
		if (!view || !state.selection.$head.parent.inlineContent) return false;
		const selection = view.dom.ownerDocument.getSelection();
		if (!selection?.rangeCount) return false;
		if (dispatch) selection.modify(alter, direction, "lineboundary");
		return true;
	};

export const lineKeys: Record<string, Command> = {
	Home: lineEdge("backward", "move"),
	End: lineEdge("forward", "move"),
	"Shift-Home": lineEdge("backward", "extend"),
	"Shift-End": lineEdge("forward", "extend"),
};
