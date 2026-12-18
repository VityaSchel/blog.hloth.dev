import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { PassThrough } from "node:stream";
import { realpathSync } from "node:fs";
import {
	forgetUploads,
	reconcileAssets,
	trackUpload,
	trashDirectory,
} from "blog.hloth.dev-editor/src/host/asset-trash";
import { trashFallback, trashedCopy } from "$editor/server/trash-fallback";

const FILES = ["abc.avif", "abc-680w.avif"];
let directory = "";

const save = (source: string) =>
	reconcileAssets(directory, source, [], async () => {});

const url = (name: string) => `/@fs${path.join(directory, name)}?v=1`;

const serve = (target: string) =>
	new Promise<{ body: string; headers: Record<string, unknown> } | "next">(
		(resolve) => {
			const headers: Record<string, unknown> = {};
			const chunks: Buffer[] = [];
			const response = new PassThrough();
			Object.assign(response, {
				setHeader: (name: string, value: unknown) => (headers[name] = value),
			});
			response.on("data", (chunk: Buffer) => chunks.push(chunk));
			response.on("end", () =>
				resolve({ body: Buffer.concat(chunks).toString(), headers }),
			);
			const request = { method: "GET", url: target } as IncomingMessage;
			trashFallback(request, response as unknown as ServerResponse, () =>
				resolve("next"),
			);
		},
	);

beforeEach(async () => {
	directory = realpathSync(
		await mkdtemp(path.join(tmpdir(), "trash-fallback-")),
	);
	for (const file of FILES) await writeFile(path.join(directory, file), file);
	trackUpload(directory, FILES);
	await save(`import img from "./abc.avif";\n`);
});

afterEach(async () => {
	forgetUploads(directory);
	await rm(trashDirectory(directory), { recursive: true, force: true });
	await rm(directory, { recursive: true, force: true });
});

test("a file still in the post is left to Vite", async () => {
	expect(trashedCopy(url("abc.avif"))).toBeUndefined();
	expect(await serve(url("abc.avif"))).toBe("next");
});

test("a trashed upload is served from the trash under its post URL", async () => {
	await save("");
	expect(trashedCopy(url("abc-680w.avif"))).toBe(
		path.join(trashDirectory(directory), "abc-680w.avif"),
	);
	const served = await serve(url("abc.avif"));
	expect(served).toEqual({
		body: "abc.avif",
		headers: {
			"content-type": "image/avif",
			"content-length": 8,
			"cache-control": "no-cache",
		},
	});
});

test("missing files that were never trashed and other URLs pass through", async () => {
	await save("");
	expect(await serve(url("other.avif"))).toBe("next");
	expect(await serve(`/src/${path.basename(directory)}/abc.avif`)).toBe("next");
	expect(await serve("/@fs/%E0%A4%A")).toBe("next");
	expect(trashedCopy(`/@fs${path.join(directory, "..", "abc.avif")}`)).toBe(
		undefined,
	);
});
