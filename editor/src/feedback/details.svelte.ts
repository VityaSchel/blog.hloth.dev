import { feedbackClock } from "./clock.svelte";
import type { ErrorDetails } from "./toast-catalog";

export type OpenDetails = ErrorDetails & {
	at: number;
	opener: HTMLElement | null;
};

export const details = $state<{ current: OpenDetails | null }>({
	current: null,
});

const focused = () =>
	typeof document !== "undefined" &&
	document.activeElement instanceof HTMLElement &&
	document.activeElement !== document.body
		? document.activeElement
		: null;

export const openDetails = ({ title, log }: ErrorDetails) => {
	details.current = {
		title,
		log,
		at: feedbackClock().now(),
		opener: focused(),
	};
};

export const closeDetails = () => {
	details.current = null;
};
