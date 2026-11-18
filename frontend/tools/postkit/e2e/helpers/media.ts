import { expect, type Locator, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { Fixtures } from "../../media/fixtures/generate";
import type { HdrFacts } from "../../media/hdr/inspect";
import type { MediaResult } from "blog.hloth.dev-editor/src/api";
import { frontendRoot } from "./paths";

const execFileAsync = promisify(execFile);

const bunJson = async <T>(script: string, args: string[]): Promise<T> => {
	const { stdout } = await execFileAsync(
		"bun",
		[path.join(frontendRoot, script), ...args],
		{ cwd: frontendRoot, maxBuffer: 16 * 1024 * 1024 },
	);
	return JSON.parse(stdout.trim().split("\n").at(-1)!) as T;
};

export const generateHdrFixtures = (directory: string) =>
	bunJson<Fixtures>("tools/postkit/media/fixtures/generate.ts", [directory]);

export const inspectHdrFiles = (files: string[]) =>
	bunJson<HdrFacts[]>("tools/postkit/media/hdr/inspect.ts", files);

export type HdrMediaResult = Extract<MediaResult, { status: "ok" }> & {
	hdr?: { headroom: number };
};

const MIME: Record<string, string> = {
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".heic": "image/heic",
	".heif": "image/heif",
	".avif": "image/avif",
	".png": "image/png",
};

const transferOf = async (
	page: Page,
	file: string,
	name = path.basename(file),
) =>
	page.evaluateHandle(
		([b64, name, type]) => {
			const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
			const transfer = new DataTransfer();
			transfer.items.add(new File([bytes], name, { type }));
			return transfer;
		},
		[
			(await readFile(file)).toString("base64"),
			name,
			MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream",
		] as const,
	);

const UPLOAD_TIMEOUT = 300_000;

const uploadResponse = (page: Page) =>
	page.waitForResponse(
		(response) => response.url().endsWith("/_editor/media"),
		{ timeout: UPLOAD_TIMEOUT },
	);

export const dropTransfer = async (
	page: Page,
	target: Locator,
	file: string,
	name?: string,
) => {
	const box = (await target.boundingBox())!;
	await target.dispatchEvent("drop", {
		dataTransfer: await transferOf(page, file, name),
		clientX: box.x + 10,
		clientY: box.y + 10,
	});
};

export const dropMedia = async (page: Page, target: Locator, file: string) => {
	const response = uploadResponse(page);
	await dropTransfer(page, target, file);
	return (await (await response).json()) as HdrMediaResult;
};

export const pasteMedia = async (page: Page, file: string) => {
	const response = uploadResponse(page);
	const transfer = await transferOf(page, file);
	await page.locator(".postkit-content").evaluate((element, data) => {
		const event = new Event("paste", { bubbles: true, cancelable: true });
		Object.defineProperty(event, "clipboardData", { value: data });
		element.dispatchEvent(event);
	}, transfer);
	return (await (await response).json()) as HdrMediaResult;
};

export const avifFiles = async (directory: string) =>
	(await readdir(directory)).filter((name) => name.endsWith(".avif")).sort();

export const removeFiles = (directory: string, names: string[]) =>
	Promise.all(
		names.map((name) => rm(path.join(directory, name), { force: true })),
	);

const METADATA_ITEMS = new Set(["Exif", "mime"]);

export const expectHdrFacts = (
	facts: HdrFacts[],
	widths: number[],
	aspect: number,
) => {
	expect(facts.map((fact) => fact.width)).toEqual(widths);
	for (const fact of facts) {
		expect(fact.alternateHeadroom).toBeGreaterThan(0);
		expect(fact.detected).toBe(true);
		expect(fact.imageIoHeadroom).toBeGreaterThan(1);
		expect(fact.metadataTags).toEqual([]);
		expect(fact.itemTypes.filter((type) => METADATA_ITEMS.has(type))).toEqual(
			[],
		);
		expect(fact.itemTypes).toContain("tmap");
		expect(fact.transformedItems).toEqual([]);
		expect(Math.abs(fact.width / fact.height - aspect)).toBeLessThan(
			0.01 * aspect,
		);
		expect(fact.gainMapBytes).toBeGreaterThan(0);
		expect(fact.gainMapBytes!).toBeLessThan(fact.baseBytes!);
		expect(fact.gainMapBytes! / fact.bytes).toBeLessThanOrEqual(0.4);
	}
};
