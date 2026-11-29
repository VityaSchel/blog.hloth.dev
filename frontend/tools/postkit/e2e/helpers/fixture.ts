import type { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { generateLargePost } from "../fixtures/generate";
import { contentDirectory, fixturesRoot, workerScoped } from "./paths";
import { fixtureSource, writeFixture } from "./server";
import { realBaseSlug, realSource, writeRealPost } from "./real-post";
import { resetPost } from "./content-sync";
import { openEditor, releaseEditor } from "./editor";
import {
	contractSource,
	copyContractMedia,
	isContractFixture,
} from "./contract-fixtures";

const SOURCES = {
	e2e: fixtureSource,
	"e2e-large": async () => generateLargePost(await fixtureSource()),
	"e2e-code": () => readFile(path.join(fixturesRoot, "code.mdx"), "utf8"),
	markdown: realSource,
	blocks: () => contractSource("blocks"),
	uploads: () => contractSource("uploads"),
	carousel: () => contractSource("carousel"),
	gallery: () => contractSource("gallery"),
} as const;

export type FixtureName = keyof typeof SOURCES;

const writers: Partial<Record<FixtureName, (source?: string) => unknown>> = {
	e2e: writeFixture,
	markdown: writeRealPost,
};

export const fixtureBaseSlug = (name: FixtureName) =>
	name === "markdown" ? realBaseSlug : `drafts/${name}`;

export const useFixture = (name: FixtureName = "e2e") => {
	const slug = workerScoped(fixtureBaseSlug(name));
	const directory = contentDirectory(slug);
	const file = path.join(directory, "index.mdx");
	const source = SOURCES[name];
	const write = async (text?: string) => {
		const writer = writers[name];
		if (writer) {
			await writer(text);
			return;
		}
		if (isContractFixture(name)) await copyContractMedia(name, directory);
		await resetPost(slug, text ?? (await source()));
	};
	return {
		slug,
		directory,
		file,
		source,
		write,
		readDisk: () => readFile(file, "utf8"),
		reset: async (page?: Page) => {
			if (page) await releaseEditor(page);
			await write();
		},
		open: (page: Page) => openEditor(page, slug),
	};
};

export type Fixture = ReturnType<typeof useFixture>;
