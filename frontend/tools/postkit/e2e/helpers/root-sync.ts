import { spawn } from "node:child_process";
import { copyFile, mkdir, readdir, rm, symlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { e2eRoot, repoRoot } from "./paths";

const EXCLUDES = [
	"node_modules",
	"src/content",
	".astro",
	".vite-cache",
	"dist",
	"dist-new",
	"test-results",
	"playwright-report",
	".DS_Store",
];

const PACKAGES = ["frontend", "editor", "shared"];

const ROOT_FILES = ["package.json", "bun.lock"];

const syncPackage = (root: string, name: string) =>
	new Promise<void>((resolve, reject) => {
		const rsync = spawn(
			"rsync",
			[
				"-a",
				"--delete",
				...EXCLUDES.flatMap((e) => ["--exclude", e]),
				`${path.join(repoRoot, name)}/`,
				`${path.join(root, name)}/`,
			],
			{ stdio: "inherit" },
		);
		rsync.on("exit", (code) =>
			code === 0 ? resolve() : reject(new Error(`rsync exited ${code}`)),
		);
	});

const linkModules = async (from: string, to: string) => {
	if (!existsSync(from)) return;
	await rm(to, { recursive: true, force: true });
	await symlink(from, to, "dir");
};

const workspaceLinks = (root: string) =>
	new Map(
		PACKAGES.map((name) => [`blog.hloth.dev-${name}`, path.join(root, name)]),
	);

const linkRootModules = async (root: string) => {
	const source = path.join(repoRoot, "node_modules");
	const target = path.join(root, "node_modules");
	await rm(target, { recursive: true, force: true });
	await mkdir(target);
	const links = workspaceLinks(root);
	for (const entry of await readdir(source))
		await symlink(
			links.get(entry) ?? path.join(source, entry),
			path.join(target, entry),
		);
};

export const syncRoot = async (root = e2eRoot) => {
	await mkdir(root, { recursive: true });
	for (const file of ROOT_FILES)
		await copyFile(path.join(repoRoot, file), path.join(root, file));
	await linkRootModules(root);
	for (const name of PACKAGES) {
		await mkdir(path.join(root, name), { recursive: true });
		await syncPackage(root, name);
		await linkModules(
			path.join(repoRoot, name, "node_modules"),
			path.join(root, name, "node_modules"),
		);
	}
};
