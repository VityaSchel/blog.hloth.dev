import { constants, existsSync } from "node:fs";
import { copyFile, mkdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { importStatement } from "../mdx-doc/declarations";
import {
	currentRun,
	PLAIN_NAME,
	saveUploads,
	trashDirectory,
	uploadsOf,
	type Upload,
} from "./asset-index";

export {
	forgetUploads,
	restartRun,
	PLAIN_NAME,
	trackUpload,
	trashDirectory,
	TRASH_ROOT,
} from "./asset-index";

const REFERENCE = /(?<![\w./-])\.\/([\w-][\w.-]*)/g;
const IMPORT =
	/^import\s+([A-Za-z_$][\w$]*)\s+from\s+["']\.\/([\w-][\w.-]*)(\?[\w&=-]+)?["']/gm;

export const frontmatterOf = (source: string) =>
	/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source)?.[1] ?? "";

export const referencedFiles = (source: string) =>
	new Set(
		[...source.matchAll(REFERENCE)].map(([, name]) => name.replace(/\.+$/, "")),
	);

const discard = async (from: string, to: string) => {
	if (!existsSync(from)) return;
	await mkdir(path.dirname(to), { recursive: true });
	try {
		await rename(from, to);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "EXDEV") throw error;
		await copyFile(from, to);
		await rm(from);
	}
};

const restore = async (from: string, to: string) => {
	if (!existsSync(from) || existsSync(to)) return;
	await copyFile(from, to, constants.COPYFILE_FICLONE);
};

export const rememberedImports = (directory: string) =>
	new Map(
		uploadsOf(directory).flatMap((upload) =>
			Object.entries(upload.imports ?? {}).map(
				([identifier, file]): [string, string] => [
					identifier,
					importStatement(identifier, `./${file}`),
				],
			),
		),
	);

const remember = (uploads: Upload[], source: string) => {
	for (const [, identifier, file, query = ""] of source.matchAll(IMPORT)) {
		const upload = uploads.find((entry) => entry.files.includes(file));
		if (upload)
			upload.imports = { ...upload.imports, [identifier]: `${file}${query}` };
	}
};

export const resolveAsset = (directory: string, specifier: string) => {
	const inPost = path.resolve(directory, specifier);
	if (!inPost.startsWith(path.resolve(directory) + path.sep)) return undefined;
	if (existsSync(inPost)) return inPost;
	const name = specifier.replace(/^\.\//, "");
	if (!PLAIN_NAME.test(name)) return undefined;
	const trashed = path.join(trashDirectory(directory), name);
	return existsSync(trashed) ? trashed : undefined;
};

export const assetModuleId = (absolute: string, root = process.cwd()) => {
	const relative = path.relative(root, absolute);
	return relative.startsWith("..") || path.isAbsolute(relative)
		? `/@fs${absolute}`
		: `/${relative}`;
};

const keepsUntilNextRun = (upload: Upload) => {
	if (!upload.sticky || (upload.deferred && upload.deferred !== currentRun()))
		return false;
	upload.deferred = currentRun();
	return true;
};

export const reconcileAssets = async (
	directory: string,
	source: string,
	acknowledged: readonly string[],
	write: () => Promise<void>,
) => {
	const uploads = uploadsOf(directory);
	const before = JSON.stringify(uploads);
	const trash = trashDirectory(directory);
	const referenced = referencedFiles(source);
	const inFront = referencedFiles(frontmatterOf(source));
	const live = (upload: Upload) =>
		upload.files.some((file) => referenced.has(file));
	remember(uploads, source);
	for (const upload of uploads.filter(live)) {
		upload.acknowledged = true;
		if (upload.files.some((file) => inFront.has(file))) upload.sticky = true;
		delete upload.deferred;
	}
	for (const upload of uploads)
		upload.acknowledged ||= acknowledged.includes(upload.files[0]);
	const wanted = new Set(
		[
			...referenced,
			...uploads.filter(live).flatMap((upload) => upload.files),
		].filter((file) => PLAIN_NAME.test(file)),
	);
	for (const file of wanted)
		await restore(path.join(trash, file), path.join(directory, file));
	await write();
	for (const upload of uploads.filter((entry) => entry.acknowledged)) {
		if (live(upload) || keepsUntilNextRun(upload)) continue;
		delete upload.deferred;
		for (const file of upload.files)
			await discard(path.join(directory, file), path.join(trash, file));
	}
	const kept = uploads.filter((upload) =>
		upload.files.some(
			(file) =>
				existsSync(path.join(directory, file)) ||
				existsSync(path.join(trash, file)),
		),
	);
	if (JSON.stringify(kept) !== before) saveUploads(directory, kept);
};
