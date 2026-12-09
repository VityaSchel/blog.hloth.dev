import { copyFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { TaggedOriginals } from "../../../media/fixtures/tagged-originals";
import type { PixelReport } from "../../../media/original/pixels";
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";
import { e2eRoot, frontendRoot, workerDirectory } from "../../helpers/paths";
import {
	releaseEditor,
	settleFrames,
	waitForRenders,
	waitForSaved,
} from "../../helpers/editor";
import { useFixture } from "../../helpers/fixture";
import { press } from "../keys";
import type { ContractContext } from "../run";

export const PANEL = "[data-postkit-inspector]";
export const LABEL = "Open original on click";
export const STANDALONE = { stem: "a47d9fb733594a52", extension: "jpg" };
export const PICTURE = { stem: "f0a77f269fae089b", extension: "heic" };
export const IMAGE_RANGE = '<Image src={imga47d9fb73} alt="" />';
export const GALLERY = [
	"<Gallery>",
	'\t<Image src={placeholder1} alt="A wide banner" />',
	'\t<Image src={imgf0a77f269} alt="A square picture" />',
	"</Gallery>",
	"",
	"",
].join("\n");

const execFileAsync = promisify(execFile);
const CHECK = "tools/postkit/media/original/check.ts";

const check = async <T>(args: string[]): Promise<T> => {
	const { stdout } = await execFileAsync(
		"bun",
		[path.join(frontendRoot, CHECK), ...args],
		{ cwd: frontendRoot, maxBuffer: 16 * 1024 * 1024 },
	);
	return JSON.parse(stdout.trim().split("\n").at(-1)!) as T;
};

export type Proof = {
	personal: string[];
	storedPersonal: string[];
	findings: { tag: string }[];
	differences: string[];
	after: PixelReport;
};

export const proveShipped = (stored: string, copy: string) =>
	check<Proof>(["prove", stored, copy]);

let tagged: Promise<TaggedOriginals> | undefined;

const taggedOriginals = () =>
	(tagged ??= check<TaggedOriginals>([
		"seed",
		workerDirectory("tagged-originals"),
	]));

export const storedDirectory = (directory: string) =>
	path.join(e2eRoot, "originals", path.basename(directory));

export const seedOriginals = async (directory: string) => {
	const files = await taggedOriginals();
	const stored = storedDirectory(directory);
	await mkdir(stored, { recursive: true });
	const seeded = {
		standalone: path.join(stored, `${STANDALONE.stem}-upload.jpg`),
		picture: path.join(stored, `${PICTURE.stem}-upload.heic`),
	};
	await copyFile(files.ultraHdr, seeded.standalone);
	await copyFile(files.heic, seeded.picture);
	return seeded;
};

export const shippedFile = (
	directory: string,
	{ stem, extension }: { stem: string; extension: string },
) => path.join(directory, `${stem}-original.${extension}`);

export const originalSwitch = (page: Page) =>
	page.locator(PANEL).getByRole("switch", { name: LABEL });

export const expectedFile = (name: string) =>
	readFile(path.join(CONTRACTS_EXPECTED, `image-original.${name}.mdx`), "utf8");

export const expectSource = async (
	page: Page,
	readDisk: () => Promise<string>,
	source: string,
	message: string,
) => {
	await waitForSaved(page);
	await expect.poll(readDisk, { message, timeout: 20_000 }).toBe(source);
};

export const undo = async ({ page }: ContractContext) => {
	await page.evaluate(() => window.__postkit!.view.focus());
	await press(page, "history.undo");
};

export const galleryVariant = (source: string) => {
	const anchor = `${IMAGE_RANGE}\n\n`;
	if (!source.includes(anchor))
		throw new Error("the real post lost its standalone image");
	return source.replace(anchor, anchor + GALLERY);
};

export const openVariant = async (
	{ page }: ContractContext,
	source: string,
) => {
	const fixture = useFixture("markdown");
	await releaseEditor(page);
	await fixture.write(source);
	await page.unroute("**/_editor/save").catch(() => undefined);
	await fixture.open(page);
	await waitForRenders(page);
	await expect.poll(fixture.readDisk).toBe(source);
};

export const openPicture = async (page: Page, index: number) => {
	const gallery = page
		.locator('.postkit-content > [data-component="Gallery"]')
		.first();
	await gallery.evaluate((node) => node.scrollIntoView({ block: "center" }));
	await waitForRenders(page);
	const item = gallery
		.locator(":scope > [data-postkit-slot] > [data-component]")
		.nth(index);
	await expect(
		item,
		"the picture's cell is placed over the grid",
	).toHaveAttribute("data-postkit-cell", String(index), { timeout: 30_000 });
	await settleFrames(page);
	await item.click({ position: { x: 40, y: 40 } });
	await expect(item).toHaveClass(/is-selected/);
	await settleFrames(page);
	const peek = page.locator("[data-postkit-peek]");
	await expect(peek.or(page.locator(PANEL)).first()).toBeVisible();
	if (await peek.isVisible()) await page.keyboard.press("Enter");
	await expect(originalSwitch(page)).toBeVisible();
	return item;
};
