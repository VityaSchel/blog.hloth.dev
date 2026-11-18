const GAP = 8;
const TOAST = "ol[data-sonner-toaster].toaster li[data-sonner-toast]";
const FAILED = '.postkit-content [data-upload-phase="failed"]';

const visible = (element: Element) => {
	const box = element.getBoundingClientRect();
	return box.width > 0 && box.height > 0 ? box : null;
};

const covered = (card: DOMRect, toast: DOMRect) =>
	card.left < toast.right &&
	card.right > toast.left &&
	card.top < toast.bottom &&
	card.bottom > toast.top;

const clearCards = () => {
	const toasts = Array.from(document.querySelectorAll(TOAST)).flatMap(
		(element) => visible(element) ?? [],
	);
	if (!toasts.length) return;
	const top = Math.min(...toasts.map((box) => box.top));
	const cards = Array.from(document.querySelectorAll(FAILED)).flatMap(
		(element) => visible(element) ?? [],
	);
	const hidden = cards.filter((card) =>
		toasts.some((toast) => covered(card, toast)),
	);
	if (!hidden.length) return;
	const shift = Math.max(...hidden.map((card) => card.bottom)) - top + GAP;
	const highest = Math.min(...cards.map((card) => card.top));
	if (highest - shift >= GAP)
		window.scrollBy({ top: shift, behavior: "instant" });
};

const SETTLED_MS = 450;

export const keepCardsClear = () => {
	requestAnimationFrame(() => requestAnimationFrame(clearCards));
	setTimeout(clearCards, SETTLED_MS);
};
