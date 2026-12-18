import { expect, type Page } from "@playwright/test";
import { copyFile, mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { contentDirectory, frontendRoot, writeAtomic } from "./paths";

export const liveSlug = "drafts/live-draft";

const liveOrigin = path.join(frontendRoot, "src/content/drafts/markdown");
const liveDirectory = contentDirectory(liveSlug);
const liveFile = path.join(liveDirectory, "index.mdx");

export const liveSource = () =>
	readFile(path.join(liveOrigin, "index.mdx"), "utf8");

export const readLiveCopy = () => readFile(liveFile, "utf8");

export const writeLiveCopy = async () => {
	await mkdir(liveDirectory, { recursive: true });
	for (const entry of await readdir(liveOrigin, { withFileTypes: true })) {
		if (!entry.isFile() || entry.name.startsWith(".")) continue;
		if (entry.name === "index.mdx") continue;
		await copyFile(
			path.join(liveOrigin, entry.name),
			path.join(liveDirectory, entry.name),
		);
	}
	const source = await liveSource();
	await writeAtomic(liveFile, source);
	return source;
};

export const waitForLivePost = (page: Page) =>
	expect
		.poll(
			async () => (await page.request.get(`/editor/${liveSlug}`)).status(),
			{ timeout: 60_000, intervals: [1000, 1500] },
		)
		.toBe(200);

export const collectErrors = (page: Page) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
	page.on("console", (message) => {
		if (message.type() !== "error") return;
		const url = message.location().url;
		const local = url === "" || url.includes("127.0.0.1");
		if (local) errors.push(`console: ${message.text()}`);
	});
	return errors;
};
