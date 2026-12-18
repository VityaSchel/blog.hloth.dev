import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
	expect,
	type FileChooser,
	type Locator,
	type Page,
} from "@playwright/test";
import { ACCEPT } from "blog.hloth.dev-editor/src/media/client.ts";
import { mockMedia } from "../../helpers/upload-mock";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";
import { ANCHOR, PNG, anchor, card } from "../upload-progress/page";
import { choose, openFromGrip } from "../insert-palette/page";
import { armChooser } from "../../helpers/file-chooser";

export { ANCHOR, anchor, card };

export type Media = Awaited<ReturnType<typeof mockMedia>>;

export const PICKED = ["IMG_10.png", "a.png", "IMG_2.png"];
export const NAME_ORDER = ["a", "IMG_2", "IMG_10"];

const PNG_BYTES = readFileSync(PNG);
const media = new WeakMap<Page, Media>();

export const tokens = (accept: string) =>
	[...new Set(accept.split(",").map((token) => token.trim()))].sort();

export const ACCEPT_TOKENS = {
	image: tokens(ACCEPT.image),
	media: tokens(ACCEPT.media),
};

export const stemOf = (name: string) => name.replace(/\.[^.]+$/, "");

export const mediaOf = async (page: Page) => {
	const known = media.get(page);
	if (known) return known;
	const mocked = await mockMedia(page);
	mocked.set({ phase: "queued", ahead: 0, progress: null });
	media.set(page, mocked);
	return mocked;
};

export const pngs = (names: string[]) =>
	names.map((name) => ({ name, mimeType: "image/png", buffer: PNG_BYTES }));

export const pickerFrom = async (page: Page, open: () => Promise<unknown>) => {
	const { picked: chooser } = await armChooser(page);
	await open();
	return chooser;
};

export const paletteRow = (page: Page, label: string) =>
	pickerFrom(page, async () => {
		await openFromGrip(page, ANCHOR);
		await choose(page, label);
	});

export const expectPicker = async (picker: FileChooser, accept: string[]) => {
	expect(picker.isMultiple(), "the picker takes several files").toBe(true);
	expect(
		tokens((await picker.element().getAttribute("accept")) ?? ""),
		"accept tokens, compared as a set",
	).toEqual(accept);
};

export const answer = async (page: Page, fail: string[] = []) => {
	const mocked = await mediaOf(page);
	await expect.poll(() => mocked.pending().length).toBeGreaterThan(0);
	const name = mocked.pending()[0];
	const stem = stemOf(name);
	await mocked.respond(
		fail.includes(name)
			? { status: "error", message: "The converter stopped with an error." }
			: { status: "ok", files: [`${stem}.avif`], identifiers: [stem] },
	);
};

export const answerAll = async (
	page: Page,
	count: number,
	fail: string[] = [],
) => {
	for (let sent = 0; sent < count; sent += 1) await answer(page, fail);
	await settleFrames(page);
};

export const dropNamed = async (
	page: Page,
	target: Locator,
	names: string[],
	at: "top" | "bottom" = "bottom",
) => {
	const transfer = await page.evaluateHandle(
		({ names, data }) => {
			const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
			const transfer = new DataTransfer();
			for (const name of names)
				transfer.items.add(new File([bytes], name, { type: "image/png" }));
			return transfer;
		},
		{ names, data: PNG_BYTES.toString("base64") },
	);
	const box = (await target.boundingBox())!;
	await target.dispatchEvent("drop", {
		dataTransfer: transfer,
		clientX: at === "top" ? box.x + 2 : box.x + box.width - 2,
		clientY: at === "top" ? box.y + 4 : box.y + box.height - 4,
	});
};

export const pasteNamed = (page: Page, name: string) =>
	page.locator(".postkit-content").evaluate(
		(element, { name, data }) => {
			const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
			const transfer = new DataTransfer();
			transfer.items.add(new File([bytes], name, { type: "image/png" }));
			const event = new Event("paste", { bubbles: true, cancelable: true });
			Object.defineProperty(event, "clipboardData", { value: transfer });
			element.dispatchEvent(event);
		},
		{ name, data: PNG_BYTES.toString("base64") },
	);

export const expected = (name: string) =>
	readFile(path.join(CONTRACTS_EXPECTED, name), "utf8");

export const diskBecomes = async (
	page: Page,
	readDisk: () => Promise<string>,
	text: string,
	message: string,
) => {
	await waitForSaved(page);
	await expect.poll(readDisk, { message, timeout: 15_000 }).toBe(text);
};

export const carouselItems = (source: string) =>
	[...source.matchAll(/<Image src=\{(\w+)\}/g)].map((match) => match[1]);

export const batchLabel = (page: Page) => page.locator("[data-upload-batch]");

export const expectBatchLabel = async (page: Page, text: string) => {
	await expect(batchLabel(page)).toHaveText(text);
	const above = await batchLabel(page).evaluate((label) => {
		const first = document.querySelector("[data-upload-slot]")!;
		const style = getComputedStyle(label);
		return {
			before: Boolean(
				label.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING,
			),
			size: `${style.fontSize}/${style.lineHeight}`,
		};
	});
	expect(above, "one 12/16 label above the card stack").toEqual({
		before: true,
		size: "12px/16px",
	});
};
