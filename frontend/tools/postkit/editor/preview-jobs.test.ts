import {
	afterAll,
	afterEach,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { PreviewFetch } from "$lib/embed/preview-fetch";
import { ensurePreview } from "$editor/server/preview-jobs";
import { previewCause } from "$editor/server/preview-cause";
import {
	PREVIEW_STUB_HEADER,
	previewNetwork,
} from "$editor/server/preview-network";

const VIDEO = "https://www.youtube.com/watch?v=abcdefghijk";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

let out = "";
let calls: string[] = [];
beforeEach(async () => {
	out = await mkdtemp(path.join(tmpdir(), "preview-jobs-"));
	calls = [];
});
afterEach(() => rm(out, { recursive: true, force: true }));

const slowSite: PreviewFetch = async (url) => {
	calls.push(url);
	await new Promise((resolve) => setTimeout(resolve, 20));
	if (url.includes("/oembed")) return Response.json({ title: "A video" });
	return new Response(JPEG, { headers: { "content-type": "image/jpeg" } });
};

describe("ensurePreview", () => {
	test("a saved preview answers present and fetches nothing", async () => {
		await writeFile(path.join(out, "youtube-abcdefghijk.json"), "{}");
		const result = await ensurePreview(
			{ name: "Embed", url: VIDEO },
			slowSite,
			out,
		);
		expect(result).toEqual({ status: "present" });
		expect(calls).toEqual([]);
	});

	test("two requests for one preview share one fetch", async () => {
		const target = { name: "Embed", url: VIDEO } as const;
		const results = await Promise.all([
			ensurePreview(target, slowSite, out),
			ensurePreview(target, slowSite, out),
		]);
		expect(results).toEqual([{ status: "fetched" }, { status: "fetched" }]);
		expect(calls.filter((url) => url.includes("/oembed"))).toHaveLength(1);
		expect(await ensurePreview(target, slowSite, out)).toEqual({
			status: "present",
		});
	});

	test("a failure answers its cause and writes no entry", async () => {
		const down: PreviewFetch = async () =>
			new Response("down", { status: 503 });
		const result = await ensurePreview(
			{ name: "RichLink", url: "https://example.com/a" },
			down,
			out,
		);
		expect(result).toEqual({
			status: "failed",
			message: "The site answered 503.",
		});
		expect(await readdir(out)).toEqual([]);
	});
});

describe("previewCause", () => {
	test("network, timeout and size errors read as sentences", () => {
		const url = "https://example.com/a";
		const timeout = new DOMException(
			"The operation timed out.",
			"TimeoutError",
		);
		expect(previewCause(timeout, url)).toBe(
			"The site took longer than 20 s to answer.",
		);
		const refused = Object.assign(new Error("Unable to connect."), {
			code: "ConnectionRefused",
		});
		expect(previewCause(refused, url)).toBe(
			"Couldn't reach example.com. Check the connection.",
		);
		expect(previewCause(new Error(`${url} is over 1000000 bytes`), url)).toBe(
			"The page is larger than 1 MB.",
		);
		expect(previewCause(new Error(`${url} is not an HTML page`), url)).toBe(
			"The link is not a web page.",
		);
	});
});

describe("previewNetwork", () => {
	const e2e = process.env.POSTKIT_E2E;
	afterAll(() => {
		if (e2e === undefined) delete process.env.POSTKIT_E2E;
		else process.env.POSTKIT_E2E = e2e;
	});
	const ask = (headers: Record<string, string> = {}) =>
		previewNetwork(
			new Request("http://127.0.0.1/_editor/preview", { headers }),
		);

	test("outside e2e runs it is the real fetch", () => {
		delete process.env.POSTKIT_E2E;
		expect(ask()).toBe(fetch);
	});

	test("e2e runs never reach the network without a loopback stub", async () => {
		process.env.POSTKIT_E2E = "1";
		await expect(ask()(VIDEO, {})).rejects.toThrow("offline");
		await expect(
			ask({ [PREVIEW_STUB_HEADER]: "https://example.com" })(VIDEO, {}),
		).rejects.toThrow("offline");
	});

	test("e2e runs send every request to the stub by host and path", async () => {
		process.env.POSTKIT_E2E = "1";
		const stub = Bun.serve({
			port: 0,
			hostname: "127.0.0.1",
			fetch: (request) => new Response(new URL(request.url).pathname),
		});
		try {
			const network = ask({
				[PREVIEW_STUB_HEADER]: `http://127.0.0.1:${stub.port}`,
			});
			const response = await network(`${VIDEO}&t=1`, {});
			expect(await response.text()).toBe("/www.youtube.com/watch");
			expect(response.url).toBe("");
		} finally {
			await stub.stop(true);
		}
	});
});
