export const DEFER_CHROME = "postkit-defer-chrome";

export const afterPaint = (work: () => void) =>
	requestAnimationFrame(() => setTimeout(work));

export const deferredChrome = (refresh: () => void, relayout: () => void) => {
	let pending = 0;
	let layoutMissed = false;
	return {
		defer: () => {
			pending += 1;
			afterPaint(() => {
				pending -= 1;
				refresh();
				if (pending || !layoutMissed) return;
				layoutMissed = false;
				relayout();
			});
		},
		layout: () => {
			if (pending) layoutMissed = true;
			else relayout();
		},
	};
};
