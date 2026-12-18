import type { EditorView } from "prosemirror-view";
import type { ListKey } from "../../chrome/palette-list";

type SlashKeys = {
	hasRows: () => boolean;
	move: (key: ListKey) => void;
	pick: () => boolean;
	close: () => void;
};

const plain = (event: KeyboardEvent) =>
	!event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey;

const ARROWS: Record<string, ListKey> = {
	ArrowDown: "next",
	ArrowUp: "previous",
};

const handled = (event: KeyboardEvent, keys: SlashKeys) => {
	if (event.key === "Escape") return (keys.close(), true);
	if (!plain(event)) return false;
	const arrow = ARROWS[event.key];
	if (arrow && keys.hasRows()) return (keys.move(arrow), true);
	return event.key === "Enter" && keys.pick();
};

export const slashKeys = (view: EditorView, keys: SlashKeys) => {
	const onkeydown = (event: KeyboardEvent) => {
		if (event.isComposing || !handled(event, keys)) return;
		event.preventDefault();
		event.stopPropagation();
	};
	view.dom.addEventListener("keydown", onkeydown, true);
	return () => view.dom.removeEventListener("keydown", onkeydown, true);
};

export const describeList = (view: EditorView, listId: string) => {
	const dom = view.dom;
	dom.setAttribute("aria-controls", listId);
	dom.setAttribute("aria-autocomplete", "list");
	return () => {
		dom.removeAttribute("aria-controls");
		dom.removeAttribute("aria-autocomplete");
		dom.removeAttribute("aria-activedescendant");
	};
};

export const markActive = (view: EditorView, id: string | undefined) => {
	if (id) view.dom.setAttribute("aria-activedescendant", id);
	else view.dom.removeAttribute("aria-activedescendant");
};

const GROUP = "[role=group]";

export const revealActive = (
	list: HTMLElement | null,
	id: string | undefined,
	keyed: boolean,
) => {
	if (!list || !id || !keyed) return;
	const row = list.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
	if (!row) return;
	const group = row.closest<HTMLElement>(GROUP);
	const first = group?.querySelector("[role=option]") === row;
	const top = first && group ? group.offsetTop : row.offsetTop;
	const bottom = row.offsetTop + row.offsetHeight;
	if (top < list.scrollTop) list.scrollTop = top;
	else if (bottom > list.scrollTop + list.clientHeight)
		list.scrollTop = bottom - list.clientHeight;
};

const TRIGGER = '[data-popover-trigger][aria-expanded="true"]';

export const closeOutside = (content: HTMLElement, close: () => void) => {
	const document = content.ownerDocument;
	const onpointerdown = (event: PointerEvent) => {
		const target = event.target;
		if (!(target instanceof Element) || event.button > 0) return;
		if (content.contains(target) || target.closest(TRIGGER)) return;
		close();
	};
	document.addEventListener("pointerdown", onpointerdown, true);
	return () => document.removeEventListener("pointerdown", onpointerdown, true);
};
