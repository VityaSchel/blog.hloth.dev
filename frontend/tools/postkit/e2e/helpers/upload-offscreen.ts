import type { Page, Route } from "@playwright/test";

const isMedia = (url: URL) => url.pathname === "/_editor/media";

export const holdMediaPosts = async (page: Page) => {
	let release = () => {};
	const gate = new Promise<void>((resolve) => (release = resolve));
	const hold = async (route: Route) => {
		if (route.request().method() !== "POST") return route.fallback();
		const response = await route.fetch({ timeout: 300_000 });
		await gate;
		await route.fulfill({ response });
	};
	await page.route(isMedia, hold);
	return () => release();
};

export const scrollCardsAway = (page: Page) =>
	page.evaluate(() => {
		document.body.style.paddingBottom = "4000px";
		window.scrollTo(0, document.documentElement.scrollHeight);
	});
