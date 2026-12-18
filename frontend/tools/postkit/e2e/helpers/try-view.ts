import {
	chromium,
	firefox,
	type Browser,
	type Locator,
	type Page,
} from "@playwright/test";

export type TryView = {
	browser: Browser;
	page: Page;
	close: () => Promise<void>;
};

export type OpenOptions = {
	theme?: "light" | "dark";
	width?: number;
	height?: number;
	engine?: "firefox" | "chromium";
	headless?: boolean;
};

export const waitForEditor = async (page: Page) => {
	await page.waitForFunction(() => Boolean(window.__postkit), null, {
		timeout: 60_000,
	});
	await page.waitForFunction(
		() => window.__postkit!.snapshot().pendingRenders === 0,
		null,
		{ timeout: 60_000 },
	);
};

export const openTry = async (
	url: string,
	options: OpenOptions = {},
): Promise<TryView> => {
	const engine = options.engine === "chromium" ? chromium : firefox;
	const browser = await engine.launch({ headless: options.headless ?? true });
	const context = await browser.newContext({
		viewport: { width: options.width ?? 700, height: options.height ?? 900 },
		deviceScaleFactor: 2,
		colorScheme: options.theme ?? "light",
		locale: "en-US",
	});
	const page = await context.newPage();
	await page.goto(url, { timeout: 120_000 });
	if (new URL(url).pathname.startsWith("/editor/")) await waitForEditor(page);
	return { browser, page, close: () => browser.close() };
};

const settled = () => {
	const near = Array.from(document.images).filter((image) => {
		const box = image.getBoundingClientRect();
		return box.bottom > -innerHeight && box.top < innerHeight * 2;
	});
	for (const image of near) image.loading = "eager";
	return (
		near.every((image) => image.complete) &&
		(window.__postkit?.snapshot().pendingRenders ?? 0) === 0
	);
};

const pendingWork = () => ({
	images: Array.from(document.images)
		.filter((image) => !image.complete)
		.map((image) => image.currentSrc || image.src),
	renders: window.__postkit?.snapshot().pendingRenders ?? 0,
});

export const settleTry = async (page: Page, timeoutMs = 120_000) => {
	await page
		.waitForFunction(settled, null, { timeout: timeoutMs, polling: 250 })
		.catch(async () => {
			const work = await page.evaluate(pendingWork);
			throw new Error(
				`settleTry: still loading after ${timeoutMs} ms: ${JSON.stringify(work)}`,
			);
		});
	await page.evaluate(
		() =>
			new Promise<void>((resolve) =>
				requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
			),
	);
};

export const revealTry = async (
	page: Page,
	target: Locator,
	block: ScrollLogicalPosition = "center",
) => {
	let last = Number.NaN;
	for (let attempt = 0; attempt < 8; attempt += 1) {
		await target.evaluate(
			(node, position) => node.scrollIntoView({ block: position }),
			block,
		);
		await settleTry(page);
		const top = (await target.boundingBox())?.y ?? Number.NaN;
		if (Math.abs(top - last) < 0.5) return;
		last = top;
	}
};
