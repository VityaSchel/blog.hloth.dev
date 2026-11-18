import { describe, expect, test } from "bun:test";
import {
	CANCEL_SLOW_TITLE,
	elapsedSuffix,
	segmentOf,
	sizedBox,
	stageLine,
} from "../src/media/card";
import { cardView, lookOf } from "../src/media/card-view";
import type { UploadState, Working } from "../src/media/machine";

const still: Working = {
	phase: "converting",
	route: "still",
	done: 0,
	total: 1,
};
const hdr: Working = { phase: "converting", route: "hdr", done: 1, total: 3 };
const card = (state: UploadState, elapsed = 0, name = "IMG_4512.jpeg") =>
	cardView({ name, state }, elapsed);

describe("stage line and elapsed time (K40)", () => {
	test("elapsed seconds join a working stage only after 3 s", () => {
		expect(stageLine(still, 2999)).toBe("Converting to AVIF");
		expect(stageLine(still, 3000)).toBe("Converting to AVIF · 3 s");
		expect(stageLine(hdr, 7400)).toBe("HDR · 1 of 3 sizes · 7 s");
		expect(stageLine({ phase: "finishing" }, 61_000)).toBe("Saving · 61 s");
	});

	test("stalled, canceling and waiting never show a count of their own", () => {
		for (const state of [
			{ phase: "stalled", from: still },
			{ phase: "canceling", from: still },
			{ phase: "waiting", ahead: 2 },
		] as UploadState[])
			expect(elapsedSuffix(state, 30_000)).toBe("");
	});
});

describe("progress mapping (content 2.1)", () => {
	test("the moving segment covers the running step", () => {
		expect(segmentOf({ phase: "probing" })).toEqual({ from: 22, to: 25 });
		expect(segmentOf(hdr)).toEqual({ from: 48, to: 72 });
		expect(segmentOf(still)).toEqual({ from: 25, to: 95 });
		expect(segmentOf({ phase: "finishing" })).toEqual({ from: 97, to: 100 });
		expect(segmentOf({ phase: "queued", ahead: 1 })).toBeNull();
	});

	test("only converting with no step total is indeterminate", () => {
		const open = card({ ...still, total: 0 });
		expect(open.percent).toBeNull();
		expect(card(still).percent).toBe(25);
	});
});

describe("early sizing (K5)", () => {
	test("a decoded landscape photo takes the block's width and aspect", () => {
		expect(sizedBox({ width: 4032, height: 3024 })).toEqual({
			width: 680,
			ratio: 4032 / 3024,
		});
	});

	test("a portrait photo is capped at 500 px tall like the site's Image", () => {
		expect(sizedBox({ width: 3024, height: 4032 })).toEqual({
			width: 375,
			ratio: 0.75,
		});
	});

	test("small or undecoded files stay the 72-px row", () => {
		expect(sizedBox({ width: 96, height: 96 })).toBeNull();
		expect(sizedBox(null)).toBeNull();
		expect(lookOf("block", null, "IMG_4512.jpeg").look).toBe("row");
	});

	test("a HEIC stays a row until done even when a size is known", () => {
		const size = { width: 4032, height: 3024 };
		expect(lookOf("block", size, "IMG_4512.HEIC").look).toBe("row");
		expect(lookOf("block", size, "IMG_4512.jpeg").look).toBe("sized");
		expect(lookOf("tile", null, "IMG_4512.heic").look).toBe("tile");
	});
});

describe("card view (panels 17, R11)", () => {
	test("a working card is busy and focusable with an enabled Cancel", () => {
		const view = card(still, 4000);
		expect(view).toMatchObject({
			tone: "working",
			busy: true,
			focusable: true,
			cancel: "enabled",
			retry: false,
			alert: null,
			stage: "Converting to AVIF · 4 s",
		});
	});

	test("Saving disables Cancel with the Almost done reason", () => {
		expect(card({ phase: "finishing" }).cancel).toBe("almost-done");
	});

	test("stalled offers Retry and Cancel", () => {
		const view = card({ phase: "stalled", from: still });
		expect(view).toMatchObject({
			tone: "stalled",
			retry: true,
			cancel: "enabled",
		});
		expect(view.stage).toBe("No word from the dev server for 20 s");
	});

	test("canceling shows a spinner and after 10 s the warning card", () => {
		expect(card({ phase: "canceling", from: still }).cancel).toBe("spinner");
		const slow = card({ phase: "canceling", from: still, slow: true });
		expect(slow.tone).toBe("slow");
		expect(slow.alert?.title).toBe(CANCEL_SLOW_TITLE);
		expect(slow.alert?.actions).toEqual(["remove", "details"]);
	});

	test("an HTTP 500 shows the error cause, and the raw text only in Details", () => {
		const view = card({
			phase: "failed",
			message: "Internal Server Error",
			http: 500,
		});
		expect(view.alert).toMatchObject({
			title: "Couldn't upload IMG_4512.jpeg",
			cause: "The dev server stopped responding.",
			retryable: true,
			log: "Internal Server Error",
		});
		expect(view.busy).toBe(false);
		expect(view.focusable).toBe(true);
	});

	test("a deterministic failure offers no Retry", () => {
		const view = card(
			{ phase: "failed", message: "x", detail: "no decode delegate" },
			0,
			"notes.heic",
		);
		expect(view.alert?.retryable).toBe(false);
		expect(view.alert?.title).toBe("Couldn't read notes.heic");
	});
});
