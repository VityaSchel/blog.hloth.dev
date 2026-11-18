import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "../helpers/page-source";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { openEditor, waitForRenders, waitForSaved } from "../helpers/editor";
import {
	readRealPost,
	realDirectory,
	realSlug,
	realSource,
	writeRealPost,
	openRealPost,
} from "../helpers/real-post";
import { renderedPost } from "../helpers/rendered";
import {
	candidateUrls,
	HDR_ALT,
	pictureByAlt,
	pictureFacts,
	presentFiles,
	servedBytes,
	sha256,
	unmirrorFacts,
	withHdrSection,
	writeGainMapSet,
} from "../helpers/hdr";
import { generateHdrFixtures } from "../helpers/media";
import {
	expectAgreedHeadroom,
	expectServedSet,
	figures,
	inspectorBadge,
	undoRedoDelete,
	uploadAndWait,
	resetRealPostMedia,
} from "../helpers/hdr-editor";
import { frontendRoot } from "../helpers/paths";
import { holdMediaQueue } from "../helpers/media-lock";

holdMediaQueue();

type Mode = "drop" | "paste";

test.describe.configure({ timeout: 180_000 });

let added: string[] = [];

test.afterEach(({ page }) => resetRealPostMedia(page, added.splice(0)));

test("b · a gain-map AVIF set renders one picture on the page and in the editor", async ({
	page,
	browser,
}) => {
	await writeGainMapSet();
	added = ["hdrfixture.avif", "hdrfixture-680w.avif", "hdrfixture-1360w.avif"];
	await writeRealPost(withHdrSection(await realSource()));
	const reader = await renderedPost(page, async (article) =>
		Boolean(await pictureByAlt(article, HDR_ALT).count()),
	);
	const onPage = await pictureFacts(pictureByAlt(reader, HDR_ALT));
	expect(onPage.sources).toHaveLength(1);
	expect(onPage.sources[0].type).toBe("image/avif");
	expect(onPage.sources[0].sizes).toBeTruthy();
	expect(onPage.sources[0].srcset).toMatch(
		/hdrfixture-680w\.avif\S* 680w, \S*hdrfixture-1360w\.avif\S* 1360w, \S*hdrfixture\.avif\S* 2040w$/,
	);
	expect(onPage.headroom).toBe("1.00");
	expect(onPage.imgSrc).toContain("webp");
	expect(onPage.currentSrc).toContain("hdrfixture-680w.avif");
	for (const url of candidateUrls(onPage.sources[0].srcset)) {
		const name = /(hdrfixture[^/?]*\.avif)/.exec(decodeURIComponent(url))![1];
		const disk = await readFile(path.join(realDirectory, name));
		expect(sha256(await servedBytes(reader, url))).toBe(sha256(disk));
	}
	const retina = await browser.newContext({
		baseURL: new URL(reader.url()).origin,
		deviceScaleFactor: 2,
	});
	try {
		const sharp = await retina.newPage();
		await gotoPage(sharp, realSlug);
		const dense = await pictureFacts(pictureByAlt(sharp, HDR_ALT));
		expect(dense.currentSrc).toContain("hdrfixture-1360w.avif");
	} finally {
		await retina.close();
	}

	await openEditor(page, realSlug);
	await figures(page).first().scrollIntoViewIfNeeded();
	await waitForRenders(page);
	const inEditor = await pictureFacts(
		pictureByAlt(page.locator(".postkit-content"), HDR_ALT),
	);
	expect(inEditor).toEqual(unmirrorFacts(onPage));
	expect(await inspectorBadge(page, "hdrfixture")).toBe("HDR · 1.0 stops");
});

test("c · a still upload keeps one AVIF, the plain picture and undo cleanup", async ({
	page,
}) => {
	await openRealPost(page);
	const favicon = path.join(frontendRoot, "public/favicon-96x96.png");
	const { created, response } = await uploadAndWait(page, favicon, "drop");
	added.push(...created);
	expect(created).toHaveLength(1);
	expect(response.hdr ?? null).toBeNull();
	expect(created[0]).not.toMatch(/-\d+w\.avif$/);
	await expect.poll(readRealPost).toContain(`./${created[0]}"`);
	expect(await inspectorBadge(page, created[0].slice(0, 8))).toBeNull();
	const reader = await renderedPost(page, async (article) =>
		Boolean(
			await article
				.locator(`source[srcset*="${created[0].slice(0, 8)}"]`)
				.count(),
		),
	);
	const picture = reader
		.locator(`picture:has(source[srcset*="${created[0].slice(0, 8)}"])`)
		.first();
	const facts = await pictureFacts(picture);
	expect(facts.sources.map((source) => source.type)).toEqual([
		"image/avif",
		"image/webp",
	]);
	expect(facts.headroom).toBeNull();
	await page.bringToFront();
	await page.locator(".postkit-content").focus();
	await page.keyboard.press("ControlOrMeta+z");
	await waitForSaved(page);
	await expect.poll(readRealPost).not.toContain(created[0]);
	await expect.poll(() => presentFiles(created)).toEqual([]);
});

const checkHdrUpload = async (page: Page, file: string, mode: Mode) => {
	const { created, response } = await uploadAndWait(page, file, mode);
	added.push(...created);
	expect(response.status).toBe("ok");
	const [stem] = response.files;
	expect([...created].sort()).toEqual([...response.files].sort());
	expect(created).toHaveLength(3);
	expect(response.files).toEqual([
		stem,
		stem.replace(".avif", "-680w.avif"),
		stem.replace(".avif", "-1360w.avif"),
	]);
	expect(response.hdr?.headroom).toBeGreaterThan(1);
	await expect.poll(readRealPost).toContain(`./${stem}"`);
	await expectAgreedHeadroom(page, stem, response.hdr!.headroom);
	await expectServedSet(page, stem);
	await undoRedoDelete(page, created, stem);
};

test("a,c · HDR uploads by drop and paste keep their AVIFs until undo or delete", async ({
	page,
}) => {
	const workspace = await mkdtemp(path.join(tmpdir(), "postkit-hdr-samples-"));
	try {
		const fixtures = await generateHdrFixtures(workspace);
		await openRealPost(page);
		await checkHdrUpload(page, fixtures.ultraHdr, "drop");
		await checkHdrUpload(page, fixtures.appleHeic, "paste");
	} finally {
		await rm(workspace, { recursive: true, force: true });
	}
});
