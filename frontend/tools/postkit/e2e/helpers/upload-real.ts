import type { Locator, Page, Request } from "@playwright/test";
import { execFile } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { fixtureDirectory } from "./server";
import { workerDirectory } from "./paths";

const execFileAsync = promisify(execFile);

export const realUploads = workerDirectory("real-uploads");

export const makeUploads = async () => {
	await mkdir(realUploads, { recursive: true });
	const at = (name: string) => path.join(realUploads, name);
	await execFileAsync("magick", [
		"-size",
		"640x420",
		"gradient:#2563eb-#f59e0b",
		at("small.png"),
	]);
	await execFileAsync("magick", [
		"-size",
		"2400x1600",
		"xc:",
		"+noise",
		"Random",
		at("large.png"),
	]);
	const broken = Buffer.alloc(20_000);
	for (let index = 0; index < broken.length; index += 1)
		broken[index] = (index * 7919) % 251;
	broken.set([0xff, 0xd8, 0xff, 0xe0], 0);
	await writeFile(at("broken.jpg"), broken);
	const header = Buffer.from("\0\0\0\x18ftypisom\0\0\0\0isommif1", "latin1");
	await writeFile(at("container.heic"), Buffer.concat([header, broken]));
	const png = await readFile(at("small.png"));
	await writeFile(at("cut.png"), png.subarray(0, 300));
	return {
		small: at("small.png"),
		large: at("large.png"),
		broken: at("broken.jpg"),
		container: at("container.heic"),
		cut: at("cut.png"),
	};
};

export const postAvifs = async () =>
	(await readdir(fixtureDirectory)).filter((name) => name.endsWith(".avif"));

export type Sample = { phase: string; percent: string; status: string };

export const recordCard = (page: Page, name: string) =>
	page.evaluate((label) => {
		const samples: { phase: string; percent: string; status: string }[] = [];
		const read = () => {
			const card = document.querySelector(`[aria-label="Upload ${label}"]`);
			if (!card) return;
			const sample = {
				phase: card.getAttribute("data-upload-phase") ?? "",
				percent:
					card
						.querySelector("[role=progressbar]")
						?.getAttribute("aria-valuenow") ?? "",
				status: card.querySelector("[data-upload-status]")?.textContent ?? "",
			};
			const last = samples.at(-1);
			if (
				!last ||
				last.phase !== sample.phase ||
				last.percent !== sample.percent ||
				last.status !== sample.status
			)
				samples.push(sample);
		};
		new MutationObserver(read).observe(document.body, {
			subtree: true,
			childList: true,
			characterData: true,
			attributes: true,
		});
		(window as unknown as { cardSamples: typeof samples }).cardSamples =
			samples;
	}, name);

export const cardSamples = (page: Page): Promise<Sample[]> =>
	page.evaluate(
		() => (window as unknown as { cardSamples: Sample[] }).cardSamples,
	);

export const clipped = (status: Locator) =>
	status.evaluate((element) => element.scrollHeight > element.clientHeight + 1);

const isMediaPost = (request: Request) =>
	request.method() === "POST" &&
	new URL(request.url()).pathname === "/_editor/media";

export const mediaPostDone = (page: Page) =>
	Promise.race([
		page.waitForEvent("requestfinished", {
			predicate: isMediaPost,
			timeout: 0,
		}),
		page.waitForEvent("requestfailed", { predicate: isMediaPost, timeout: 0 }),
	]);

export { jobSettled } from "./media-lock";
