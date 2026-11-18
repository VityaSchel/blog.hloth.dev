import type { Page } from "@playwright/test";

type ToastWatch = { counts: Set<number>; observer: MutationObserver };

declare global {
	interface Window {
		__toastWatch?: ToastWatch;
	}
}

export const visibleToastCounts = async (page: Page) => {
	await page.evaluate(() => {
		const visible = () =>
			Array.from(document.querySelectorAll("li[data-sonner-toast]")).filter(
				(toast) => {
					const box = toast.getBoundingClientRect();
					return (
						box.width > 0 &&
						box.height > 0 &&
						getComputedStyle(toast).visibility !== "hidden"
					);
				},
			).length;
		const counts = new Set([visible()]);
		const observer = new MutationObserver(() => counts.add(visible()));
		observer.observe(document.body, {
			subtree: true,
			childList: true,
			attributes: true,
		});
		window.__toastWatch = { counts, observer };
	});
	return {
		read: () =>
			page.evaluate(() => {
				const watch = window.__toastWatch!;
				watch.observer.disconnect();
				return [...watch.counts].sort();
			}),
	};
};
