import { expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { candidateUrls, pictureFacts, servedBytes, sha256 } from "./hdr";
import { renderedPost } from "./rendered";
import { fixtureDirectory, fixtureSlug } from "./server";

const stemOf = (file: string) => path.basename(file, ".avif");

const pictureWith = (scope: Page, stem: string) =>
	scope
		.locator(
			`picture:has(img[src*="${stem}"]), picture:has(source[srcset*="${stem}"])`,
		)
		.first();

export const decodesInEditor = (page: Page, file: string) =>
	expect
		.poll(
			() =>
				page.evaluate((stem) => {
					const images = Array.from(
						document.querySelectorAll<HTMLImageElement>(".postkit-content img"),
					).filter((image) =>
						decodeURIComponent(image.currentSrc).includes(stem),
					);
					return (
						images.length > 0 && images.every((image) => image.naturalWidth > 0)
					);
				}, stemOf(file)),
			{ timeout: 30_000 },
		)
		.toBe(true);

export const servedOnPage = async (page: Page, file: string, hdr: boolean) => {
	const stem = stemOf(file);
	const reader = await renderedPost(
		page,
		async (article) => (await pictureWith(article.page(), stem).count()) > 0,
		fixtureSlug,
	);
	try {
		const facts = await pictureFacts(pictureWith(reader, stem));
		expect(facts.headroom !== null, `gain map detected for ${file}`).toBe(hdr);
		const urls = [
			...facts.sources.flatMap((source) => candidateUrls(source.srcset)),
			...(facts.imgSrc ? [facts.imgSrc] : []),
		];
		expect(urls.length).toBeGreaterThan(1);
		for (const url of urls) {
			const response = await reader.request.get(url);
			expect(response.status(), url).toBe(200);
			expect(response.headers()["content-type"]).toMatch(/^image\//);
			const name = /([0-9a-f]{16}(?:-\d+w)?\.avif)/.exec(
				decodeURIComponent(url),
			)?.[1];
			if (!hdr || !name || url.includes("/_image")) continue;
			const disk = await readFile(path.join(fixtureDirectory, name));
			expect(sha256(await servedBytes(reader, url))).toBe(sha256(disk));
		}
		expect(
			await pictureWith(reader, stem).evaluate(
				(node) => node.querySelector("img")!.naturalWidth,
			),
		).toBeGreaterThan(0);
	} finally {
		await reader.close();
	}
};
