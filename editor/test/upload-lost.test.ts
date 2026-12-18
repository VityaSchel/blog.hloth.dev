import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { DEAD_MS, STALL_MS } from "../src/media/stall";
import {
	DEAD_MESSAGE,
	NETWORK_MESSAGE,
	transition,
	type UploadEvent,
} from "../src/media/machine";
import type { JobStatus } from "../src/media/protocol";
import type { Entry } from "../src/media/upload-entry";
import { FakeRequest, fakeClock, polls } from "./upload-lost-fixture";

const { transfer } = await import("../src/media/upload-transfer");

const tick = () => Bun.sleep(0);

const status = (phase: JobStatus["phase"], revision: number): JobStatus => ({
	id: "j",
	revision,
	phase,
	ahead: 0,
	progress: null,
});

const running: Entry[] = [];

const start = () => {
	const { clock, advance } = fakeClock();
	const finished: string[] = [];
	const entry: Entry = {
		upload: {
			id: "u",
			name: "photo.heic",
			file: new File([new Uint8Array(10)], "photo.heic"),
			preview: null,
			size: null,
			since: 0,
			state: { phase: "waiting", ahead: 0 },
		},
		slug: "drafts/x",
		complete: () => {},
		stop: () => {},
		cancel: () => {},
		batch: "b",
		attempt: 0,
	};
	const step = (target: Entry, event: UploadEvent) => {
		target.upload = {
			...target.upload,
			state: transition(target.upload.state, event),
		};
	};
	transfer(
		entry,
		step,
		() => finished.push("done"),
		() => {},
		clock,
	);
	running.push(entry);
	const phase = () => entry.upload.state.phase;
	return { entry, advance, finished, phase };
};

const converting = async () => {
	const run = start();
	await tick();
	polls.shift()?.answer(Response.json(status("probing", 1)));
	await tick();
	expect(run.phase()).toBe("probing");
	return run;
};

const loseServer = async () => {
	const run = await converting();
	FakeRequest.last.onerror?.();
	await tick();
	return run;
};

beforeEach(() => {
	polls.length = 0;
});

afterEach(() => {
	for (const entry of running.splice(0)) entry.stop();
});

describe("the POST connection drops while the server is unreachable", () => {
	test("the card keeps working, reads stalled at 20 s and fails at 60 s", async () => {
		const run = await loseServer();
		expect(run.phase()).toBe("probing");
		expect(run.finished).toEqual([]);
		polls.shift()?.refuse();
		run.advance(STALL_MS - 1000);
		expect(run.phase()).toBe("probing");
		run.advance(1000);
		expect(run.phase()).toBe("stalled");
		run.advance(DEAD_MS - STALL_MS);
		expect(run.entry.upload.state).toEqual({
			phase: "failed",
			message: DEAD_MESSAGE,
		});
		expect(run.finished).toEqual(["done"]);
	});

	test("an unknown job after the server returns fails at once with Retry", async () => {
		const run = await loseServer();
		polls
			.shift()
			?.answer(Response.json({ status: "unknown" }, { status: 404 }));
		await tick();
		expect(run.entry.upload.state).toEqual({
			phase: "failed",
			message: DEAD_MESSAGE,
		});
		expect(run.finished).toEqual(["done"]);
	});

	test("a job that ended without its answer fails instead of waiting forever", async () => {
		const run = await loseServer();
		polls.shift()?.answer(Response.json(status("done", 2)));
		await tick();
		expect(run.entry.upload.state).toEqual({
			phase: "failed",
			message: NETWORK_MESSAGE,
		});
	});

	test("a live server's poll answers keep the card working", async () => {
		const run = await loseServer();
		run.advance(STALL_MS - 1000);
		polls.shift()?.answer(Response.json(status("finishing", 2)));
		await tick();
		run.advance(STALL_MS - 1000);
		expect(run.phase()).toBe("finishing");
	});
});

describe("an HTTP answer still settles at once", () => {
	test("a 500 page fails with its status", async () => {
		const run = await converting();
		FakeRequest.last.answer(500, "Internal Server Error");
		await tick();
		expect(run.entry.upload.state).toMatchObject({
			phase: "failed",
			http: 500,
		});
		expect(run.finished).toEqual(["done"]);
	});

	test("a 404 before the connection drops never ends the card", async () => {
		const run = start();
		await tick();
		polls
			.shift()
			?.answer(Response.json({ status: "unknown" }, { status: 404 }));
		await tick();
		expect(run.phase()).toBe("uploading");
	});
});
