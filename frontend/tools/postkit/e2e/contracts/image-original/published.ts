import { existsSync } from "node:fs";
import { link, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { contentDirectory, workerScoped } from "../../helpers/paths";
import { sha256 } from "../../helpers/hdr";

export const servedSha = async (page: Page, url: string) => {
	const response = await page.request.get(new URL(url, page.url()).href);
	expect(response.ok(), `${url} serves`).toBe(true);
	return sha256(await response.body());
};

export const fileSha = async (file: string) => sha256(await readFile(file));

const PAGE_SLUG = "drafts/originals-page";

const importLine = (lines: string[], name: string) =>
	lines.find((line) => line.startsWith(`import ${name} from `));

export const publishedPage = async (
	disk: string,
	directory: string,
	stem: string,
) => {
	const lines = disk.split("\n");
	const original = lines.find(
		(line) => line.startsWith("import ") && line.includes(`${stem}-original`),
	);
	const name = original?.split(" ")[1];
	const image = lines.find((line) => line.includes(`original={${name}}`));
	const source = /src=\{(\w+)\}/.exec(image ?? "")?.[1] ?? "";
	const sourceImport = importLine(lines, source);
	if (!original || !image || !sourceImport)
		throw new Error(`no image with a ${stem} original on disk`);
	const target = contentDirectory(workerScoped(PAGE_SLUG));
	await mkdir(target, { recursive: true });
	for (const file of await readdir(directory))
		if (file.startsWith(stem) && !existsSync(path.join(target, file)))
			await link(path.join(directory, file), path.join(target, file));
	await writeFile(
		path.join(target, "index.mdx"),
		`---\ntitle: "Originals page"\n---\n\n${sourceImport}\n${original}\n\n${image.trim()}\n`,
	);
	return workerScoped(PAGE_SLUG);
};

export const pageLink = async (page: Page, slug: string, stem: string) => {
	const context = await page.context().browser()!.newContext();
	const reader = await context.newPage();
	const { origin } = new URL(page.url());
	const link = reader.locator(`a.img-container[href*="${stem}-original"]`);
	await expect(async () => {
		await reader.goto(`${origin}/${slug}`);
		await expect(link.first()).toBeAttached({ timeout: 5_000 });
	}).toPass({ timeout: 60_000 });
	const found = {
		href: (await link.first().getAttribute("href"))!,
		type: await link.first().getAttribute("type"),
		count: await link.count(),
	};
	const sha = await servedSha(reader, found.href);
	await context.close();
	return { ...found, sha };
};

export const inPost = (file: string) => existsSync(file);
