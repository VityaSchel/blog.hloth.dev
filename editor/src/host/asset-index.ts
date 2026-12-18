import { createHash, randomUUID } from "node:crypto";
import {
	mkdirSync,
	readFileSync,
	realpathSync,
	renameSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export type Upload = {
	files: string[];
	acknowledged: boolean;
	imports?: Record<string, string>;
	sticky?: boolean;
	deferred?: string;
};

let run = randomUUID();

export const currentRun = () => run;

export const restartRun = () => (run = randomUUID());

export const PLAIN_NAME = /^[\w-][\w.-]*$/;

const IMPORTED_FILE = /^[\w-][\w.-]*(\?[\w&=-]+)?$/;

const INDEX = "index.json";
const indexes = new Map<string, Upload[]>();

export const TRASH_ROOT = path.join(realpathSync(tmpdir()), "postkit-trash");

export const trashDirectory = (directory: string) =>
	path.join(
		TRASH_ROOT,
		createHash("sha256").update(path.resolve(directory)).digest("hex"),
	);

const isImports = (value: unknown) =>
	value === undefined ||
	(typeof value === "object" &&
		value !== null &&
		Object.entries(value).every(
			([identifier, file]) =>
				/^[A-Za-z_$][\w$]*$/.test(identifier) &&
				typeof file === "string" &&
				IMPORTED_FILE.test(file),
		));

const isUpload = (value: unknown): value is Upload => {
	const { files, acknowledged, imports, sticky, deferred } = (value ??
		{}) as Partial<Upload>;
	return (
		isImports(imports) &&
		(sticky === undefined || typeof sticky === "boolean") &&
		(deferred === undefined || typeof deferred === "string") &&
		Array.isArray(files) &&
		files.length > 0 &&
		files.every((file) => typeof file === "string" && PLAIN_NAME.test(file)) &&
		typeof acknowledged === "boolean"
	);
};

const load = (trash: string): Upload[] => {
	try {
		const parsed = JSON.parse(
			readFileSync(path.join(trash, INDEX), "utf8"),
		) as {
			uploads?: unknown;
		};
		return Array.isArray(parsed.uploads) ? parsed.uploads.filter(isUpload) : [];
	} catch {
		return [];
	}
};

export const uploadsOf = (directory: string): Upload[] => {
	const trash = trashDirectory(directory);
	const cached = indexes.get(trash);
	if (cached) return cached;
	const loaded = load(trash);
	indexes.set(trash, loaded);
	return loaded;
};

export const saveUploads = (directory: string, uploads: Upload[]) => {
	const trash = trashDirectory(directory);
	indexes.set(trash, uploads);
	mkdirSync(trash, { recursive: true });
	const staging = path.join(trash, `.${INDEX}.${process.pid}.tmp`);
	writeFileSync(staging, JSON.stringify({ uploads }));
	renameSync(staging, path.join(trash, INDEX));
};

export const trackUpload = (directory: string, files: string[]) => {
	const [primary] = files;
	if (!primary || !files.every((file) => PLAIN_NAME.test(file))) return;
	const others = uploadsOf(directory).filter(
		(upload) => upload.files[0] !== primary,
	);
	saveUploads(directory, [
		...others,
		{ files: [...new Set(files)], acknowledged: false },
	]);
};

export const forgetUploads = (directory: string) =>
	indexes.delete(trashDirectory(directory));
