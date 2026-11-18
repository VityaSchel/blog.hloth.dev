export const FREEZE_CSS = `
*, *::before, *::after {
	animation-duration: 0s !important;
	animation-delay: 0s !important;
	animation-iteration-count: 1 !important;
	transition-duration: 0s !important;
	transition-delay: 0s !important;
	caret-color: transparent !important;
}
html { scrollbar-gutter: stable; }
video::-webkit-media-controls-timeline,
video::-webkit-media-controls-current-time-display,
video::-webkit-media-controls-time-remaining-display { display: none !important; }
`;

const ID = "gallery-freeze";

export const installFreeze = (target: Document = document) => {
	if (target.getElementById(ID)) return;
	const style = target.createElement("style");
	style.id = ID;
	style.textContent = FREEZE_CSS;
	target.head.append(style);
};

export const applyTheme = (
	theme: "light" | "dark",
	root: HTMLElement = document.documentElement,
) => {
	root.dataset.theme = theme;
	root.style.colorScheme = theme;
};
