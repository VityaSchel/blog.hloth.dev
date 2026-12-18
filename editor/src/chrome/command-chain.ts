import {
	Selection,
	type Command,
	type EditorState,
	type Transaction,
} from "prosemirror-state";

const collect = (state: EditorState, commands: Command[]) => {
	const tr = state.tr;
	let current = state;
	const step = (next: Transaction) => {
		next.steps.forEach((change) => tr.step(change));
		current = current.apply(next);
	};
	for (const command of commands) command(current, step);
	return { tr, current };
};

export const chain =
	(...commands: Command[]): Command =>
	(state, dispatch) => {
		const { tr, current } = collect(state, commands);
		if (!tr.docChanged) return false;
		const selection = Selection.fromJSON(tr.doc, current.selection.toJSON());
		dispatch?.(tr.setSelection(selection).scrollIntoView());
		return true;
	};

export const repeat =
	(command: Command, more: (state: EditorState) => boolean): Command =>
	(state, dispatch) => {
		let current = state;
		const commands: Command[] = [];
		while (more(current) && commands.length < 16) {
			const next = collect(current, [command]).current;
			if (next === current) break;
			commands.push(command);
			current = next;
		}
		return chain(...commands)(state, dispatch);
	};
