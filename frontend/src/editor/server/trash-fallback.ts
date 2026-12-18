import { createReadStream, existsSync, statSync } from "node:fs";
import path from "node:path";
import type { Connect } from "vite";
import { resolveAsset } from "blog.hloth.dev-editor/src/host/asset-trash";

const TYPES: Record<string, string> = {
	".avif": "image/avif",
	".webp": "image/webp",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".gif": "image/gif",
	".svg": "image/svg+xml",
	".mp4": "video/mp4",
	".webm": "video/webm",
	".mov": "video/quicktime",
};

const requestedFile = (url: string) => {
	if (!url.startsWith("/@fs/")) return undefined;
	try {
		return decodeURIComponent(url.slice("/@fs".length).split("?")[0]);
	} catch {
		return undefined;
	}
};

export const trashedCopy = (url: string) => {
	const file = requestedFile(url);
	if (!file || existsSync(file)) return undefined;
	return resolveAsset(path.dirname(file), `./${path.basename(file)}`);
};

export const trashFallback: Connect.NextHandleFunction = (
	request,
	response,
	next,
) => {
	if (request.method !== "GET" && request.method !== "HEAD") return next();
	const trashed = trashedCopy(request.url ?? "");
	if (!trashed) return next();
	const extension = path.extname(trashed).toLowerCase();
	response.setHeader(
		"content-type",
		TYPES[extension] ?? "application/octet-stream",
	);
	response.setHeader("content-length", statSync(trashed).size);
	response.setHeader("cache-control", "no-cache");
	if (request.method === "HEAD") return void response.end();
	createReadStream(trashed).pipe(response);
};
