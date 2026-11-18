import { describe, expect, test } from "bun:test";
import {
	createProgressTracker,
	progressLine,
	type Live,
	type ProgressLine,
} from "../src/media/batch-progress";
import { placeOffScreen } from "../src/media/off-screen";
import type { UploadState } from "../src/media/machine";

const converting: UploadState = {
	phase: "converting",
	route: "still",
	done: 1,
	total: 2,
};
const queued: UploadState = { phase: "queued", ahead: 1 };
const done: UploadState = {
	phase: "done",
	result: { status: "ok", files: ["a.avif"], identifiers: ["a"] },
};
const failed: UploadState = { phase: "failed", message: "Broken." };

const live = (id: string, state: UploadState, type = "image/jpeg"): Live => {
	const name = `${id}.${type.split("/")[1]}`;
	return { id, name, file: new File([""], name, { type }), state };
};

const offScreen =
	(...ids: string[]) =>
	(id: string) =>
		ids.includes(id);

describe("the multi-upload progress line (content 2.3, K34)", () => {
	test.each<[string, Live[], string[], Partial<ProgressLine> | null]>([
		["one file never gets one", [live("a", converting)], ["a"], null],
		[
			"every card on screen",
			[live("a", converting), live("b", queued)],
			[],
			null,
		],
		[
			"a working card off screen",
			[live("a", converting), live("b", queued), live("c", queued)],
			["c"],
			{ current: 1, total: 3, stage: "Converting to AVIF", noun: "image" },
		],
		[
			"only settled cards off screen",
			[live("a", done), live("b", converting)],
			["a"],
			null,
		],
		[
			"settled cards advance the count",
			[live("a", done), live("b", failed), live("c", converting)],
			["c"],
			{ current: 3, total: 3 },
		],
		[
			"a canceled card leaves the count",
			[live("a", { phase: "canceled" }), live("b", queued), live("c", queued)],
			["b"],
			{ current: 1, total: 2, stage: "Waiting · 1 ahead" },
		],
		[
			"a mixed batch is files",
			[live("a", converting), live("b", converting, "video/mp4")],
			["a"],
			{ noun: "file" },
		],
		[
			"nothing left working",
			[live("a", done), live("b", failed)],
			["a", "b"],
			null,
		],
	])("%s", (_, members, away, expected) => {
		const line = progressLine(members, offScreen(...away));
		if (expected === null) expect(line).toBeNull();
		else expect(line).toMatchObject(expected);
	});

	test("the bar is the mean of the cards' bars", () => {
		const line = progressLine(
			[live("a", done), live("b", converting)],
			offScreen("b"),
		);
		expect(line?.fraction).toBeCloseTo((1 + 0.6) / 2);
	});
});

const tracker = (away: Set<string>) => {
	const log: string[] = [];
	const watched = new Set<string>();
	let queued: (() => void)[] = [];
	const progress = createProgressTracker({
		offScreen: (id) => away.has(id),
		observe: (id) => watched.add(id),
		release: (id) => watched.delete(id),
		show: (batch, line) =>
			log.push(`show ${batch} ${line.current}/${line.total} ${line.stage}`),
		dismiss: (batch) => log.push(`dismiss ${batch}`),
		schedule: (run) => queued.push(run),
	});
	const flush = () => {
		const runs = queued;
		queued = [];
		for (const run of runs) run();
	};
	return { progress, log, watched, flush };
};

describe("the progress toast follows the cards", () => {
	test("shows when a card scrolls off, updates in place and dismisses when all are back", () => {
		const away = new Set<string>();
		const { progress, log, watched, flush } = tracker(away);
		progress.change("b1", [live("a", converting), live("b", queued)]);
		flush();
		expect(log).toEqual([]);
		expect([...watched]).toEqual(["a", "b"]);
		away.add("b");
		progress.refresh();
		flush();
		progress.change("b1", [live("a", done), live("b", converting)]);
		progress.change("b1", [live("a", done), live("b", converting)]);
		flush();
		progress.refresh();
		flush();
		away.clear();
		progress.refresh();
		flush();
		expect(log).toEqual([
			"show b1 1/2 Converting to AVIF",
			"show b1 2/2 Converting to AVIF",
			"dismiss b1",
		]);
	});

	test("end reports a shown toast so the outcome replaces it, and releases the cards", () => {
		const away = new Set(["b"]);
		const { progress, watched, flush } = tracker(away);
		progress.change("b1", [live("a", converting), live("b", queued)]);
		flush();
		expect(progress.working("b1")).toEqual(["a", "b"]);
		expect(progress.end("b1")).toBe(true);
		expect(progress.end("b1")).toBe(false);
		expect([...watched]).toEqual([]);
	});

	test("a batch that never left the screen reports nothing to replace", () => {
		const { progress, flush } = tracker(new Set());
		progress.change("b1", [live("a", converting), live("b", queued)]);
		flush();
		expect(progress.end("b1")).toBe(false);
	});
});

describe("an upload with no place on the page counts as off screen", () => {
	test("no card and no field", () => {
		expect(placeOffScreen(null)).toBe(true);
	});
});
