import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import {
	contentDirectory,
	fixturesRoot,
	realPostFixture,
	writeAtomic,
} from "./paths";
import { copyChanged } from "./disk-copy";

const real = (name: string) => path.join(realPostFixture, name);

export const CONTRACT_FIXTURES = {
	blocks: { file: "blocks.mdx", media: { "banner.avif": real("banner.avif") } },
	uploads: {
		file: "uploads.mdx",
		media: { "banner.avif": real("banner.avif") },
	},
	carousel: {
		file: "carousel.mdx",
		media: {
			"banner.avif": real("banner.avif"),
			"carousel-one.avif": real("f0a77f269fae089b.avif"),
			"carousel-two.avif": real("banner.avif"),
		},
	},
	gallery: {
		file: "gallery.mdx",
		media: {
			"banner.avif": real("banner.avif"),
			"gallery-one.avif": real("banner.avif"),
			"gallery-two.avif": real("f0a77f269fae089b.avif"),
			"gallery-three.avif": real("a47d9fb733594a52-680w.avif"),
		},
	},
} as const;

export type ContractFixtureName = keyof typeof CONTRACT_FIXTURES;

export const isContractFixture = (name: string): name is ContractFixtureName =>
	name in CONTRACT_FIXTURES;

export const contractSource = (name: ContractFixtureName) =>
	readFile(path.join(fixturesRoot, CONTRACT_FIXTURES[name].file), "utf8");

export const copyContractMedia = async (
	name: ContractFixtureName,
	directory: string,
) => {
	await mkdir(directory, { recursive: true });
	for (const [target, source] of Object.entries(CONTRACT_FIXTURES[name].media))
		await copyChanged(source, path.join(directory, target));
};

export const writeContractPosts = async (scope: (slug: string) => string) => {
	for (const name of Object.keys(CONTRACT_FIXTURES) as ContractFixtureName[]) {
		const directory = contentDirectory(scope(`drafts/${name}`));
		await copyContractMedia(name, directory);
		await writeAtomic(
			path.join(directory, "index.mdx"),
			await contractSource(name),
		);
	}
};
