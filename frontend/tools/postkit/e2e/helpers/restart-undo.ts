import { expect, test, type Page } from "@playwright/test";
import { figures } from "./upload";
import { fixtureDirectory, fixtureSlug } from "./server";
import { postTrash } from "./trash";

const FIGURE = '.postkit-content figure[data-component="Image"]';

export const trash = () => postTrash(fixtureDirectory);

export const countToasts = (page: Page) =>
	page.evaluate(() => {
		const seen = new Set<Element>();
		const read = () =>
			document
				.querySelectorAll("[data-sonner-toast]")
				.forEach((toast) => seen.add(toast));
		new MutationObserver(read).observe(document.body, {
			subtree: true,
			childList: true,
		});
		Object.assign(window, {
			restartToasts: () => seen.size,
			restartTab: "kept",
		});
	});

export const toasts = (page: Page) =>
	page.evaluate(() => (Reflect.get(window, "restartToasts") as () => number)());

export const watchBrokenImages = (page: Page) =>
	page.evaluate((selector) => {
		const broken = new Set<string>();
		const inspect = (img: HTMLImageElement) => {
			if (img.complete && img.naturalWidth === 0 && img.currentSrc)
				broken.add(img.currentSrc);
		};
		const scan = () => {
			document
				.querySelectorAll<HTMLImageElement>(`${selector} img`)
				.forEach(inspect);
			requestAnimationFrame(scan);
		};
		document.addEventListener(
			"error",
			(event) => {
				const target = event.target as Element;
				if (target instanceof HTMLImageElement && target.closest(selector))
					broken.add(target.currentSrc || target.src);
			},
			true,
		);
		scan();
		Object.assign(window, { restartBroken: () => [...broken] });
	}, FIGURE);

export const brokenImages = (page: Page) =>
	page.evaluate(() =>
		(Reflect.get(window, "restartBroken") as () => string[])(),
	);

export const renderTrashed = async (page: Page, identifier: string) => {
	const src = { kind: "expression", name: "src", value: identifier };
	const alt = { kind: "string", name: "alt", value: "" };
	const render = await page.request.post("/_editor/render", {
		data: {
			slug: fixtureSlug,
			items: [{ key: "k", name: "Image", attributes: [src, alt] }],
		},
	});
	expect(render.status()).toBe(200);
	const { results } = (await render.json()) as {
		results: { k: { status: string; html?: string } };
	};
	expect(results.k.status, JSON.stringify(results.k)).toBe("ok");
	const url = /<img[^>]+src="([^"]+)"/.exec(results.k.html!)![1];
	const image = url.replaceAll("&#38;", "&").replaceAll("&amp;", "&");
	console.log(`trash render ${decodeURIComponent(image).slice(0, 110)}`);
	expect((await page.request.get(image)).status()).toBe(200);
};

export const selectedNodes = (page: Page) =>
	page.evaluate(() => {
		const { doc, selection } = window.__postkit!.view.state;
		return doc.slice(selection.from, selection.to).content.toJSON() as unknown;
	});

const loadedImage = (figures: Element[], name: string) =>
	figures
		.flatMap((figure) => Array.from(figure.querySelectorAll("img")))
		.some(
			(img) =>
				img.complete &&
				img.naturalWidth > 0 &&
				decodeURIComponent(img.currentSrc).includes(name.split(".")[0]),
		);

const imageStates = (images: HTMLImageElement[]) =>
	images.map((img) => [img.complete, img.naturalWidth, img.currentSrc]);

export const imageLoaded = async (page: Page, file: string) => {
	await figures(page).first().scrollIntoViewIfNeeded();
	const loaded = () => figures(page).evaluateAll(loadedImage, file);
	await expect
		.poll(loaded, { timeout: 90_000 })
		.toBe(true)
		.catch(async (error: unknown) => {
			const images = figures(page).locator("img").evaluateAll(imageStates);
			console.log(`images ${JSON.stringify(await images)}`);
			throw error;
		});
};

export const shoot = async (page: Page, name: string) => {
	for (const scheme of ["light", "dark"] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		const file = test.info().outputPath(`${name}-${scheme}.png`);
		await page.screenshot({ path: file });
	}
	await page.emulateMedia({ colorScheme: "light" });
};
