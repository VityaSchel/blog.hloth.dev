import { afterEach, beforeEach, expect, test } from "bun:test";
import { bufferPage } from "$editor/server/page-body";

const encoder = new TextEncoder();

const streamedPage = (chunks: string[], failure?: Error) => ({
	[Symbol.asyncIterator]() {
		let index = 0;
		return {
			async next() {
				await new Promise((resolve) => setTimeout(resolve, 2));
				if (index < chunks.length)
					return { done: false, value: encoder.encode(chunks[index++]) };
				if (failure) throw failure;
				return { done: true, value: undefined };
			},
		};
	},
});

const page = (chunks: string[], failure?: Error) =>
	new Response(streamedPage(chunks, failure) as unknown as BodyInit, {
		status: 200,
		headers: { "content-type": "text/html" },
	});

let escaped: unknown[] = [];
const record = (reason: unknown) => escaped.push(reason);
beforeEach(() => {
	escaped = [];
	process.on("unhandledRejection", record);
});
afterEach(() => {
	process.off("unhandledRejection", record);
});

test("a page that fails mid-stream rejects once without an unhandled rejection", async () => {
	const failure = new Error("Service argument must be provided for this URL");
	await expect(
		bufferPage(page(["<!DOCTYPE html>", "<main>"], failure)),
	).rejects.toBe(failure);
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(escaped).toEqual([]);
});

test("a streamed page keeps its status, headers and rewritten html", async () => {
	const buffered = await bufferPage(page(["<p>", "ok</p>"]), (html) =>
		html.toUpperCase(),
	);
	expect(buffered.status).toBe(200);
	expect(buffered.headers.get("content-type")).toBe("text/html");
	expect(await buffered.text()).toBe("<P>OK</P>");
});
