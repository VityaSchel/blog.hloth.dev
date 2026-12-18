import type { Page } from "@playwright/test";
import { settleFrames } from "./editor";

const DONATE = ".paywall > div:last-child > a[href]";
const ATTEMPTS = 3;

const hydrateOnce = async (page: Page) => {
	const height = await page.evaluate(
		() => document.documentElement.scrollHeight,
	);
	for (let top = 0; top < height; top += 600) {
		await page.evaluate((y) => window.scrollTo(0, y), top);
		await settleFrames(page);
	}
	await page
		.waitForFunction(
			() => document.querySelectorAll("astro-island[ssr]").length === 0,
			null,
			{ timeout: 20_000 },
		)
		.catch(() => undefined);
	await page.evaluate((selector) => {
		for (const link of Array.from(
			document.querySelectorAll<HTMLAnchorElement>(selector),
		)) {
			link.addEventListener("click", (event) => event.preventDefault(), {
				once: true,
			});
			link.click();
		}
	}, DONATE);
	await page.evaluate(() => window.scrollTo(0, 0));
	await settleFrames(page);
};

const MARK = "__postkitHydrating";

export const markDocument = (page: Page) =>
	page.evaluate((key) => Reflect.set(window, key, true), MARK);

export const sameDocument = (page: Page) =>
	page.evaluate((key) => key in window, MARK).catch(() => false);

export const hydrateIslands = async (page: Page) => {
	for (let attempt = 1; ; attempt += 1) {
		await page.waitForLoadState("load");
		await markDocument(page);
		const failure = await hydrateOnce(page).then(
			() => null,
			(error: unknown) => error,
		);
		const reloaded =
			/navigation/.test(String(failure)) || !(await sameDocument(page));
		if (!reloaded) {
			if (failure) throw failure;
			return;
		}
		if (attempt === ATTEMPTS)
			throw new Error(
				`[e2e] the page navigated during each of ${ATTEMPTS} hydration passes`,
				{ cause: failure },
			);
		console.warn(
			`[e2e] ${page.url()} reloaded during hydration; hydrating it again`,
		);
		await page.waitForLoadState("load");
		await page.evaluate(() => document.fonts.ready);
	}
};

export const keepDocument = async <T>(
	page: Page,
	during: () => Promise<T>,
	again: () => Promise<void>,
) => {
	await markDocument(page);
	const result = await during();
	if (await sameDocument(page)) return result;
	console.warn(`[e2e] ${page.url()} reloaded meanwhile; preparing it again`);
	await page.waitForLoadState("load");
	await again();
	return result;
};
