import { TABLE_SCROLL_CLASS } from "blog.hloth.dev-shared/src/table-scroll";

export const isTableScroller = (
	target: EventTarget | null,
): target is HTMLElement =>
	target instanceof HTMLElement &&
	target.classList.contains(TABLE_SCROLL_CLASS);

export const tableScroller = (table: HTMLElement): HTMLElement => {
	const parent = table.parentElement;
	return isTableScroller(parent) ? parent : table;
};
