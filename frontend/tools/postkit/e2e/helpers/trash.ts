import { existsSync, realpathSync } from "node:fs";
import { readdir, rm } from "node:fs/promises";
import path from "node:path";
import { trashDirectory } from "blog.hloth.dev-editor/src/host/asset-index.ts";
import { e2eFrontend } from "./paths";

const COLLECTIONS = ["blog", "drafts"];

export const postTrash = (directory: string) =>
	trashDirectory(realpathSync(directory));

const postDirectories = async () => {
	const directories: string[] = [];
	for (const collection of COLLECTIONS) {
		const root = path.join(e2eFrontend, "src/content", collection);
		if (!existsSync(root)) continue;
		for (const entry of await readdir(root, { withFileTypes: true }))
			if (entry.isDirectory()) directories.push(path.join(root, entry.name));
	}
	return directories;
};

export const clearTrash = async () => {
	for (const directory of await postDirectories())
		await rm(postTrash(directory), { recursive: true, force: true });
};
