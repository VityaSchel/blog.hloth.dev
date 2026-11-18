import "./dom";
import { afterEach, expect, test } from "bun:test";
import { JOB_POLL_MS } from "../src/media/protocol";
import { createFakeHost } from "../src/gallery/FakeHost";
import { createFakeMedia } from "../src/gallery/fake-media";
import { galleryXhr } from "../src/gallery/fake-xhr";
import { flush, manualClock, settled } from "./gallery-clock";

const realFetch = globalThis.fetch;
afterEach(() => {
	globalThis.fetch = realFetch;
});

test("media.step releases held polls in revision order", async () => {
	const { clock } = manualClock();
	const media = createFakeMedia(clock);
	expect((await media.poll("a", -1)).phase).toBe("queued");
	const held = settled(media.poll("a", 0));
	await flush();
	expect(held.done).toBe(false);
	expect(media.held("a")).toBe(1);
	media.step("a", { phase: "probing" });
	media.step("a", {
		phase: "converting",
		progress: {
			phase: "converting",
			route: "hdr",
			done: 2,
			total: 3,
			step: "encode",
		},
	});
	await flush();
	expect(held.value).toMatchObject({ id: "a", revision: 1, phase: "probing" });
	const second = await media.poll("a", 1);
	expect(second).toMatchObject({
		revision: 2,
		phase: "converting",
		progress: { done: 2, total: 3 },
	});
});

test("a held poll answers with the latest status after the poll window", async () => {
	const { clock, advance } = manualClock();
	const media = createFakeMedia(clock);
	const held = settled(media.poll("a", 0));
	await advance(JOB_POLL_MS - 1);
	expect(held.done).toBe(false);
	await advance(1);
	expect(held.value).toMatchObject({ revision: 0, phase: "queued" });
});

test("silence holds every poll, step included, until it ends", async () => {
	const { clock, advance } = manualClock();
	const media = createFakeMedia(clock);
	const held = settled(media.poll("a", 0));
	media.silence(20_000);
	media.step("a", { phase: "probing" });
	await advance(19_999);
	expect(held.done).toBe(false);
	await advance(1);
	expect(held.value?.phase).toBe("probing");
});

test("finish, fail and cancelAck answer the POST; DELETE is recorded", async () => {
	const media = createFakeMedia(manualClock().clock);
	const answers: unknown[] = [];
	media.finish("early");
	media.post("early", undefined, (response) => answers.push(response));
	media.post("bad", undefined, (response) => answers.push(response));
	media.fail("bad", {
		message: "ImageIO could not decode the file.",
		retry: false,
	});
	media.post("gone", undefined, (response) => answers.push(response));
	media.remove("gone");
	media.cancelAck("gone");
	expect(answers).toEqual([
		{ status: "ok", files: ["./gallery.avif"], identifiers: ["galleryImage"] },
		{
			status: "error",
			message: "ImageIO could not decode the file.",
			retry: false,
		},
		{ status: "error", message: "Upload canceled.", canceled: true },
	]);
	expect((await media.poll("gone", 0)).phase).toBe("canceled");
	expect(media.deleted()).toBe(1);
	expect(media.jobs()).toEqual(["early", "bad", "gone"]);
});

test("fetch routes save, media and document to memory and passes render through", async () => {
	const passed: string[] = [];
	globalThis.fetch = async function (this: unknown, input: RequestInfo | URL) {
		if (this !== undefined && this !== globalThis)
			throw new TypeError("Illegal invocation");
		passed.push(String(input));
		return new Response("{}");
	} as typeof fetch;
	const { clock, advance } = manualClock();
	const host = createFakeHost({ clock });
	const save = (body: object) =>
		host.fetch("/_editor/save", { method: "POST", body: JSON.stringify(body) });
	expect(await (await save({ id: 1 })).json()).toEqual({
		status: "saved",
		version: 1,
	});
	host.save.fail(1);
	expect((await save({ id: 2 })).status).toBe(500);
	host.save.conflict();
	expect(await (await save({ id: 3 })).json()).toEqual({
		status: "conflict",
		version: 1,
	});
	host.save.offline();
	expect(save({ id: 4 })).rejects.toBeInstanceOf(TypeError);
	host.save.offline(false);
	host.save.delay(500);
	const delayed = settled(save({ id: 5 }));
	await advance(499);
	expect(delayed.done).toBe(false);
	await advance(1);
	await flush();
	expect(delayed.done).toBe(true);
	expect(host.save.payloads()).toHaveLength(5);
	expect(
		await (await host.fetch("/_editor/media?job=x&after=-1")).json(),
	).toMatchObject({ id: "x", phase: "queued" });
	expect(
		(await host.fetch("/_editor/media?job=x", { method: "DELETE" })).status,
	).toBe(204);
	expect(host.media.deleted()).toBe(1);
	expect(
		(await (await host.fetch("/_editor/document?slug=a")).json()).version,
	).toBe(2);
	expect(
		(await host.fetch("/_editor/render", { method: "POST", body: "{}" }))
			.status,
	).toBe(200);
	expect(passed).toEqual(["/_editor/render"]);
});

test("install fakes the watch stream and diverge reaches it", () => {
	const host = createFakeHost();
	const original = globalThis.EventSource;
	host.install();
	const received: string[] = [];
	const source = new EventSource("/_editor/watch?slug=a&client=b");
	source.onmessage = (event) => received.push(event.data);
	host.watch.diverge();
	expect(received).toEqual(['{"origin":"external"}']);
	source.close();
	expect(host.watch.sources()).toBe(0);
	host.uninstall();
	expect(globalThis.EventSource).toBe(original);
	expect(globalThis.fetch).toBe(realFetch);
});

test("the media POST goes through the fake XMLHttpRequest", async () => {
	const media = createFakeMedia(manualClock().clock);
	const Xhr = galleryXhr(XMLHttpRequest, media);
	const send = (job: string) => {
		const request = new Xhr();
		const form = new FormData();
		form.set("job", job);
		form.set("file", new File(["abc"], "photo.heic"));
		const loaded: number[] = [];
		const done = new Promise<{ status: number; text: string }>((resolve) => {
			request.upload.onprogress = (event) => loaded.push(event.loaded);
			request.onload = () =>
				resolve({ status: request.status, text: request.responseText });
			request.onabort = () => resolve({ status: 0, text: "aborted" });
		});
		request.open("POST", "/_editor/media");
		request.send(form);
		return { request, done, loaded };
	};
	const ok = send("ok");
	media.finish("ok", { files: ["./a.avif"] });
	expect((await ok.done).status).toBe(200);
	expect(JSON.parse((await ok.done).text).files).toEqual(["./a.avif"]);
	expect(ok.loaded).toEqual([3]);
	expect(media.fileName("ok")).toBe("photo.heic");
	const bad = send("bad");
	media.fail("bad");
	expect((await bad.done).status).toBe(422);
	const stopped = send("stop");
	stopped.request.abort();
	expect((await stopped.done).text).toBe("aborted");
});
