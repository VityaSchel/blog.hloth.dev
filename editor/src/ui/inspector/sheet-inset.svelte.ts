const SHEET_ATTRIBUTE = "data-postkit-sheet";
const INSET_PROPERTY = "--postkit-sheet-inset";

const state = $state({ inset: 0 });

export const sheetInset = () => state.inset;

export const setSheetInset = (owner: Document, inset: number) => {
	state.inset = inset;
	const root = owner.documentElement;
	if (inset > 0) {
		root.setAttribute(SHEET_ATTRIBUTE, "");
		root.style.setProperty(INSET_PROPERTY, `${inset}px`);
		root.style.scrollPaddingBottom = `${inset}px`;
		return;
	}
	root.removeAttribute(SHEET_ATTRIBUTE);
	root.style.removeProperty(INSET_PROPERTY);
	root.style.scrollPaddingBottom = "";
};
