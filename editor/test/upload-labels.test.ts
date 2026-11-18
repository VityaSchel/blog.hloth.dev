import { describe, expect, test } from "bun:test";
import {
	CANCELING_LABEL,
	STALLED_LABEL,
	percentOf,
	statusText,
} from "../src/media/card";
import {
	DEAD_MESSAGE,
	canCancel,
	canRetry,
	isSettled,
	isStalled,
	isWorking,
	statusText as machineText,
	type UploadState,
	type Working,
} from "../src/media/machine";

const still: Working = {
	phase: "converting",
	route: "still",
	done: 1,
	total: 2,
};
const hdr: Working = { phase: "converting", route: "hdr", done: 2, total: 3 };
const video: Working = {
	phase: "converting",
	route: "video",
	done: 1,
	total: 2,
};
const big: Working = {
	phase: "uploading",
	loaded: 3.2 * 1048576,
	total: 8.1 * 1048576,
};

const LABELS: [UploadState, string, number | null][] = [
	[{ phase: "waiting", ahead: 0 }, "Waiting to upload", 0],
	[{ phase: "waiting", ahead: 2 }, "Waiting · 2 ahead", 0],
	[big, "Uploading · 3.2 of 8.1 MB", 6],
	[
		{ phase: "uploading", loaded: 1024, total: 4096 },
		"Uploading · 1 of 4 KB",
		4,
	],
	[
		{ phase: "uploading", loaded: 10, total: 10 },
		"Uploaded · starting conversion",
		15,
	],
	[{ phase: "queued", ahead: 2 }, "Waiting · 2 ahead", 15],
	[{ phase: "queued", ahead: 0 }, "Waiting to convert", 15],
	[{ phase: "probing" }, "Reading the file", null],
	[still, "Converting to AVIF", 56],
	[hdr, "HDR · 2 of 3 sizes", 69],
	[video, "Encoding video · 1 of 2", 56],
	[
		{ phase: "converting", route: "still", done: 0, total: 0 },
		"Converting to AVIF",
		null,
	],
	[{ phase: "finishing" }, "Saving", 96],
	[{ phase: "stalled", from: hdr }, "No word from the dev server for 20 s", 69],
	[{ phase: "canceling", from: still }, "Canceling…", 56],
	[
		{ phase: "done", result: { status: "ok", files: [], identifiers: [] } },
		"Added",
		100,
	],
	[
		{ phase: "failed", message: DEAD_MESSAGE },
		"The dev server stopped responding.",
		null,
	],
	[{ phase: "canceled" }, "Canceled", null],
];

describe("upload card labels (K40)", () => {
	for (const [state, label, percent] of LABELS)
		test(`${state.phase} reads "${label}" at ${percent}%`, () => {
			expect(statusText(state)).toBe(label);
			expect(machineText(state)).toBe(label);
			expect(percentOf(state)).toBe(percent);
		});

	test("the client-only labels are the K40 copy", () => {
		expect(STALLED_LABEL).toBe("No word from the dev server for 20 s");
		expect(CANCELING_LABEL).toBe("Canceling…");
	});

	test("no label spells cancelled or mentions inserting", () => {
		for (const [state] of LABELS)
			expect(statusText(state)).not.toMatch(/cancelled|insert/i);
	});
});

describe("upload state predicates", () => {
	const failed = (retry?: boolean): UploadState => ({
		phase: "failed",
		message: "x",
		...(retry === undefined ? {} : { retry }),
	});

	test("only done, failed and canceled are settled", () => {
		const settled = LABELS.filter(([state]) => isSettled(state)).map(
			([state]) => state.phase,
		);
		expect(settled).toEqual(["done", "failed", "canceled"]);
	});

	test("retry is offered on a transient failure, a stall and a cancel", () => {
		expect(canRetry(failed())).toBe(true);
		expect(canRetry(failed(true))).toBe(true);
		expect(canRetry(failed(false))).toBe(false);
		expect(canRetry({ phase: "stalled", from: still })).toBe(true);
		expect(canRetry({ phase: "canceled" })).toBe(true);
		expect(canRetry({ phase: "canceling", from: still })).toBe(false);
		expect(canRetry(still)).toBe(false);
	});

	test("cancel is offered until the card settles or is already canceling", () => {
		const cancelable = LABELS.filter(([state]) => canCancel(state)).map(
			([state]) => state.phase,
		);
		expect(new Set(cancelable)).toEqual(
			new Set([
				"waiting",
				"uploading",
				"queued",
				"probing",
				"converting",
				"finishing",
				"stalled",
			]),
		);
	});

	test("stalled is its own phase", () => {
		expect(isStalled({ phase: "stalled", from: still })).toBe(true);
		expect(isStalled(still)).toBe(false);
	});

	test("server work counts as working, through a stall too", () => {
		expect(isWorking({ phase: "uploading", loaded: 5, total: 10 })).toBe(false);
		expect(isWorking({ phase: "uploading", loaded: 10, total: 10 })).toBe(true);
		expect(isWorking({ phase: "probing" })).toBe(true);
		expect(isWorking(still)).toBe(true);
		expect(isWorking({ phase: "stalled", from: still })).toBe(true);
		expect(isWorking({ phase: "finishing" })).toBe(false);
		expect(isWorking({ phase: "waiting", ahead: 2 })).toBe(false);
	});
});
