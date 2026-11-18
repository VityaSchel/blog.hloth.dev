import {
	Plugin,
	PluginKey,
	Selection,
	type EditorState,
	type Transaction,
} from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { mountLiveRegions } from "../media/live-regions";
import { mapCards } from "../media/card-anchor";
import { installCardKeys } from "./upload-keys";

export type PlaceholderRender = {
	dom: () => HTMLElement;
	destroy?: (dom: Node) => void;
	side?: number;
};

type Placeholder = PlaceholderRender & {
	id: number;
	pos: number;
	home?: number;
};

type Action =
	| { add: Placeholder[] }
	| { remove: number }
	| { pin: number[]; at: number };

type Spec = { id: number; placeholder: Placeholder };

export const uploadKey = new PluginKey<DecorationSet>("uploads");
let nextId = 1;

const slotDom = (placeholder: Placeholder) => () => {
	const dom = placeholder.dom();
	dom.dataset.placeholder = String(placeholder.id);
	return dom;
};

const widget = (placeholder: Placeholder) =>
	Decoration.widget(placeholder.pos, slotDom(placeholder), {
		id: placeholder.id,
		placeholder,
		key: `upload-${placeholder.id}`,
		side: placeholder.side ?? placeholder.id,
		ignoreSelection: true,
		stopEvent: () => true,
		destroy: placeholder.destroy,
	});

const byId = (id: number) => (spec: unknown) => (spec as Spec).id === id;

const pinned = (
	set: DecorationSet,
	doc: PmNode,
	{ pin, at }: { pin: number[]; at: number },
) => {
	const moving = set.find(undefined, undefined, (spec) =>
		pin.includes((spec as Spec).id),
	);
	const moved = moving.map((decoration) =>
		widget({ ...(decoration.spec as Spec).placeholder, pos: at }),
	);
	return set.remove(moving).add(doc, moved);
};

export const uploads = () =>
	new Plugin<DecorationSet>({
		key: uploadKey,
		state: {
			init: () => DecorationSet.empty,
			apply(tr, set) {
				const mappedSet = mapCards(set, tr, widget);
				const action = tr.getMeta(uploadKey) as Action | undefined;
				if (!action) return mappedSet;
				if ("add" in action)
					return mappedSet.add(tr.doc, action.add.map(widget));
				if ("pin" in action) return pinned(mappedSet, tr.doc, action);
				return mappedSet.remove(
					mappedSet.find(undefined, undefined, byId(action.remove)),
				);
			},
		},
		props: { decorations: (state) => uploadKey.getState(state) },
		view: (view) => {
			const unmount = mountLiveRegions(view.dom.parentElement ?? document.body);
			const removeKeys = installCardKeys(view);
			return {
				destroy: () => {
					removeKeys();
					unmount();
				},
			};
		},
	});

export const addPlaceholders = (
	view: EditorView,
	pos: number,
	requests: PlaceholderRender[],
) => {
	const placeholders = requests.map((request) => ({
		...request,
		id: nextId++,
		pos,
	}));
	view.dispatch(view.state.tr.setMeta(uploadKey, { add: placeholders }));
	return placeholders.map((placeholder) => placeholder.id);
};

export const placeholderPosition = (state: EditorState, id: number) =>
	uploadKey.getState(state)?.find(undefined, undefined, byId(id))[0]?.from;

export const focusReturnFrom = (view: EditorView, id: number) => {
	const pos = placeholderPosition(view.state, id);
	return () => {
		const active = document.activeElement;
		if (pos === undefined || (active && active !== document.body)) return;
		const { doc } = view.state;
		const near = Selection.near(
			doc.resolve(Math.min(pos, doc.content.size)),
			-1,
		);
		view.dispatch(view.state.tr.setSelection(near));
		view.focus();
	};
};

export const pinPlaceholders = (tr: Transaction, pin: number[], at: number) =>
	pin.length ? tr.setMeta(uploadKey, { pin, at }) : tr;

export const removePlaceholder = (view: EditorView, id: number) =>
	view.dispatch(view.state.tr.setMeta(uploadKey, { remove: id }));

const textCard = (name: string) => () => {
	const element = document.createElement("div");
	element.className = "postkit-upload";
	element.textContent = `Converting ${name}…`;
	return element;
};

export const addPlaceholder = (view: EditorView, pos: number, name: string) =>
	addPlaceholders(view, pos, [{ dom: textCard(name) }])[0];
